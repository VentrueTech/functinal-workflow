/*
  Este código exporta uma função que seleciona um esquema de pipeline elegível com base dos dados do evento.
*/

// Importa a função recursiveRequire
const recursiveRequire = require('@ventrue/recursive-require');

// Exporta uma função que recebe um basePath, um pipelineName e um eventData como parâmetros
module.exports = (basePath, pipelineName, eventData, context) => {
  // Usa a função recursiveRequire para obter os esquemas do pipeline especificado
  const schemas = recursiveRequire(basePath)[pipelineName];
  // Filtra as versões elegíveis do esquema
  const eligible = Object.keys(schemas)
    .filter((version) => version !== 'default')
    .filter((version) => schemas[version](eventData).eligible(eventData, context));
  // Obtém a versão do esquema a ser usada
  const version = eligible.length === 0 ? 'default' : eligible[0];
  // Verifica se há várias versões elegíveis e lança um erro se for o caso
  if (eligible.length > 1) throw new Error('multiple pipeline schemas for this request');
  // Retorna o esquema selecionado com o nome e a versão do pipeline
  return { ...schemas[version](eventData, context), name: pipelineName, version };
};
