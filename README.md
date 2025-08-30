# InsightPulse

This is a lightweight telemetry and tracing designed for Node.js TypeScript applications running on AWS Lambda, built for integration with **InsightPulse** — a Smart Issue Detection & Recommendation System.

## Features
- Structured logging
- Function-level tracing
- JSON output for easy ingestion
- Designed for AWS Lambda and CloudWatch Logs

## Usage

```ts
import { Logger, trace } from 'insightpulse-sdk';

export const handler = trace("myLambdaHandler", async (event) => {
  Logger.info("Lambda invoked", { event });
  // your logic
});
```

## Install
```sh
npm install insightpulse-sdk
```
