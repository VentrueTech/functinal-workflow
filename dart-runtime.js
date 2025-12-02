const { exec } = require('child_process');
const path = require('path');

// Function to execute a Dart script
function runDartScript({ dartPath, providerName, decisionFile, jsonEventData }) {
  // Define the path to the Dart runtime script
  const runtimeScript = path.join(__dirname, '/dart_runtime.dart');
  // Define the path to the Dart providers
  const dartProviders = path.join(dartPath, `/${providerName}`);
  // Define the arguments for the Dart runtime script
  const args = [dartProviders, providerName, decisionFile, jsonEventData];
  // Return a new Promise to make the function asynchronous
  return new Promise((resolve, reject) => {
    // Execute the Dart runtime script with the specified arguments
    exec(`dart ${runtimeScript} ${args.join(' ')}`, (error, stdout) => {
      // If there's an error, reject the Promise with the error
      if (error) {
        reject(error);
        return;
      }
      // If there's no error, resolve the Promise with the script result
      resolve(JSON.parse(stdout));
    });
  });
}

// Export a function that prepares arguments for the runDartScript function
module.exports = (dartPath, providerName, decisionFile) => (eventData, context) => {
  // Get the logger from context
  const { logger } = context;
  // Convert event data to double-stringified JSON
  const jsonEventData = JSON.stringify(JSON.stringify(eventData));
  // Log the start of provider execution
  logger.debug(`running DART RUNTIME provider ${providerName} with decision file ${decisionFile}`);
  // Execute the Dart script
  const result = runDartScript({ dartPath, providerName, decisionFile, jsonEventData });
  // Log the end of provider execution
  logger.debug(`finished DART RUNTIME provider ${providerName} with decision file ${decisionFile}`);
  // Return the result of the Dart script execution
  return result;
};
