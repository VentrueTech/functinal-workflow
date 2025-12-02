const path = require('path');
const pipelineFinder = require('./pipeline-finder');
const pipelineRunner = require('./pipeline-runner');

const initilize = async (eventData, context) => {
  const { config } = context;
  const pipelineFolder = config.pipelineFolders?.flows || 'pipelines';
  const pipeline = pipelineFinder(
    path.join(config.basePath, pipelineFolder),
    eventData.pipelineName,
    eventData,
  );

  return pipeline;
};

 const run = async (pipeline, eventData, context) => {
   return pipelineRunner(pipeline, eventData, context);
 }


module.exports = {
  //TODO: export a function to build a pipeline object from a definition and validate it
  initilize,
  run,
}