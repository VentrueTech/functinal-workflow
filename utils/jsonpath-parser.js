/*
  Este código exporta uma função que analisa os dados de um json com um padrão especificado usando a 
  biblioteca jsonpath-plus e retorna um array com os resultados.
*/

// Importa a biblioteca jsonpath-plus
const { JSONPath } = require('jsonpath-plus');

// Função para montar um valor com um caminho especificado
const mountValueWithPath = (startValue, path, allResults) => {
  let outputValue = startValue;

  // Reduz o caminho da direita para a esquerda para construir o valor de saída
  path.reduceRight((_, item) => {
    outputValue = { [item]: outputValue };
  }, null);

  // Adiciona o valor de saída ao array allResults
  allResults.push(outputValue);
};

// Função para analisar os dados com um padrão especificado
const parse = (data, pattern) => {
  // Divide o padrão em caminhos separados por vírgulas
  const paths = pattern.split(',').filter((item) => item.trim() !== '');

  // Usa a função JSONPath para obter as propriedades correspondentes aos caminhos especificados
  const properties = paths.map((item) =>
    JSONPath({ path: `${item}`, json: data, wrap: false, resultType: 'pointer' }),
  );

  // Usa a função JSONPath para obter os valores correspondentes aos caminhos especificados
  const values = paths.map((item) =>
    JSONPath({
      path: `${item}`,
      json: data,
      wrap: false,
      resultType: 'value',
    }),
  );

  // Verifica se não há valores e retorna um erro se for o caso
  if (!values.length) return { error: 'fields pattern results in error', ...data };

  // Cria um array para armazenar os resultados
  const allResults = [];
  values.map((i, idx) => {
    if (properties[idx]) {
      if (Array.isArray(properties[idx])) {
        const listOfPaths = properties[idx].map((item) => item.replace('/', '').split('/'));
        listOfPaths.map((path, index) => {
          mountValueWithPath(i[index], path, allResults);
        });
      } else {
        const completePath = properties[idx].replace('/', '').split('/');
        mountValueWithPath(i, completePath, allResults);
      }
    }
  });
  return allResults;
};

// Exporta uma função que analisa os dados com um padrão especificado e trata erros
module.exports = (data, pattern) => {
  try {
    return parse(data, pattern);
  } catch (error) {
    console.error(error);
    return { error: 'invalid pattern at fields', ...data };
  }
};
