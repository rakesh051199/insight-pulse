export const Telemetry = {
  capture() {
    return {
      functionName: process.env.AWS_LAMBDA_FUNCTION_NAME,
      region: process.env.AWS_REGION,
      memorySize: process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE,
      runtime: process.env.AWS_EXECUTION_ENV,
      timestamp: new Date().toISOString(),
    };
  },
};
