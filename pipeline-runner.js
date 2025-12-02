/*
  Este código exporta uma função assíncrona que executa um pipeline especificado e retorna o resultado.
*/

// Importa os módulos necessários
const { performance } = require('perf_hooks');
const path = require('path');
const { JSONPath } = require('jsonpath-plus');
const jsonpathParser = require('./utils/jsonpath-parser');
const pipelineProvidersLoad = require('./pipeline-providers-load');

// Exporta uma função assíncrona que recebe um pipeline e um contexto como parâmetros
module.exports = async (pipeline, context) => {
  // Obtém o logger e o config do contexto
  const { logger, config } = context;

  const pipelineRunnerSpan = context.apm.startSpan(`[Pipeline] - ${pipeline.name}`, 'Pipeline');
  logger.info(`start running pipeline "${pipeline.name}" version "${pipeline.version}"`);
  // Obtém o tempo de início da execução
  const start = performance.now();
  // Obtém a pasta de provedores do config ou usa o valor padrão
  const providersFolder = config.pipelineFolders?.services || '/services';
  const dartServicesFolder = config.pipelineFolders?.dartServices || '/dartServices';
  // Obtém o caminho da pasta de provedores js
  const jsPath = path.join(config.basePath, providersFolder);
  // Obtém o caminho da pasta de provedores dart
  const dartPath = path.join(config.basePath, dartServicesFolder);
  // Usa a função pipelineProvidersLoad para carregar os provedores do pipeline
  const providers = pipelineProvidersLoad(jsPath, dartPath, pipeline);
  // Obtém os campos do eventData do pipeline
  const fields = pipeline.eventData?.fields || pipeline.eventData?.query?.fields;
  // Define uma função para encontrar um provedor específico
  const findProvider = (provider, stepName) => {
    // Obtém o escopo do provedor
    const providerScope = providers[stepName];
    // Obtém a função do provedor com base na decisão ou usa a função padrão
    const providerFn = providerScope[provider.decision] || providerScope.default;
    // Lança um erro se a função do provedor não for encontrada
    if (!providerFn) {
      throw new Error(`provider ${provider.name} at ${stepName} not found`);
    }
    // Retorna a função do provedor
    return providerFn;
  };

  let skipTo;
  // Reduz as etapas do pipeline para executar cada etapa e obter o resultado final
  const result = await pipeline.steps.reduce(async (accumulated, step) => {
    const stepRunnerSpan = context.apm.startSpan(`[Step] - ${step.name}`, 'Step');

    // Aguarda o resultado acumulado da etapa anterior
    const currentData = await accumulated;
    // Obtém o tempo de início da execução da etapa atual
    const enlapsed = { start: performance.now() };
    // Obtém o nome, provedor e provedores paralelos da etapa atual
    const { name, provider, parallelProviders } = step;
    let ret;

    logger.debug(`running step >'${pipeline.name}>${step.name}`);
    // Verifica se há um skipTo e se este step é o alvo do skip
    if (!skipTo || skipTo == name) {
      // Verifica se a condição da etapa é verdadeira ou não definida
      if (!step.condition || step.condition(currentData)) {
        // Se a etapa tem um provedor, usa a função findProvider para obter a função do provedor e executá-la
        if (provider) {
          if (step.async) {
            findProvider(provider, name)(currentData, context);
          } else ret = await findProvider(provider, name)(currentData, context);
        }
        // Se a etapa tem provedores paralelos, usa a função findProvider para obter as funções dos provedores e executá-las em paralelo
        if (parallelProviders) {
          if (step.async) {
            Promise.all(
              parallelProviders.map((parallelItem) =>
                findProvider(parallelItem, name)(currentData, context),
              ),
            );
          } else
            ret = await Promise.all(
              parallelProviders.map((parallelItem) =>
                findProvider(parallelItem, name)(currentData, context),
              ),
            );
        }

        // verifica se há um skipTo e se armazena o resultado
        const nextEvent = { ...currentData, ...{ [name]: ret } };
        skipTo = step.skipTo ? step.skipTo(nextEvent) : undefined;
      } else {
        logger.debug(`skipped by condition...${step.name}`);
        ret = currentData[name];
      }
    } else {
      logger.debug(`skipped by skipTo...${step.name}`);
      ret = currentData[name];
    }
    // Obtém o tempo de término da execução da etapa atual
    enlapsed.end = performance.now();
    logger.debug(
      `finished running step >${pipeline.name}>${step.name} within ${(
        enlapsed.end - enlapsed.start
      ).toFixed(2)} milliseconds`,
    );
    stepRunnerSpan?.end();

    // Retorna o currentData atualizado com o resultado da etapa atual
    return { ...currentData, ...{ [name]: ret } };
  }, Promise.resolve(pipeline.eventData));
  // Usa a função JSONPath para obter o resultado final com base no caminho de saída especificado no pipeline
  const [parsedOutput] = JSONPath({ path: pipeline.output || '$', json: result });

  // Verifica se há campos especificados no eventData do pipeline
  if (fields) {
    let resultOutput = {};
    // Usa a função jsonpathParser para analisar os campos especificados no resultado final
    const output = jsonpathParser(parsedOutput, fields);

    if (output?.length > 0) {
      const merge = (target, source) => Object.assign(target, source);
      output.map((item) => {
        resultOutput = merge(resultOutput, item);
      });
    }

    return resultOutput;
  }
  // Obtém o tempo de término da execução do pipeline
  const end = performance.now();
  pipelineRunnerSpan?.end();
  logger.info(
    `finished running pipeline "${pipeline.name}" version "${pipeline.version}" within ${(
      end - start
    ).toFixed(2)} milliseconds`,
  );
  return parsedOutput;
};
