// Este código exporta uma função que obtém os provedores de um pipeline especificado usando a função recursiveRequire.

// Importa a função recursiveRequire e o módulo path
const recursiveRequire = require('@ventrue/recursive-require');
const path = require('path');
const dartRuntime = require('./dart-runtime');

// Exporta uma função que recebe um basePath e um pipeline como parâmetros
module.exports = (basePath, dartpath, pipeline) => {
  // Reduz as etapas do pipeline para obter os provedores de cada etapa
  const result = pipeline.steps.reduce((allProviders, step) => {
    let providers = {};
    // Verifica se a etapa tem um provedor e usa a função recursiveRequire para obter os provedores
    if (step.provider) {
      // Verifica se o provedor é do tipo dart
      if (step.runtime === 'dart') {
        const providerName = step.provider.name;
        const decisionFile = step.provider.decision;
        // Usa a função dartRuntime para obter a função do provedor dart
        providers = {
          ...providers,
          [providerName]: { [decisionFile]: dartRuntime(dartpath, providerName, decisionFile) },
        };
      } else {
        // Usa a função recursiveRequire para obter os provedores Node
        providers = {
          ...providers,
          ...recursiveRequire(path.join(basePath, `/${step.provider.name}`)),
        };
      }
    }
    // Verifica se a etapa tem provedores paralelos e usa a função recursiveRequire para obter os provedores
    if (step.parallelProviders) {
      providers = step.parallelProviders.reduce(
        (acc, provider) => ({
          ...acc,
          ...recursiveRequire(path.join(basePath, provider.name)),
        }),
        {},
      );
    }

    // Adiciona os provedores da etapa ao objeto allProviders
    return { ...allProviders, [step.name]: providers };
  }, {});
  // Retorna o objeto result com os provedores de cada etapa do pipeline
  return result;
};
