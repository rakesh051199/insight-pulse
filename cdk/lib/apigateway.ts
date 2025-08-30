import { RemovalPolicy } from 'aws-cdk-lib';
import { AccessLogField, AccessLogFormat, RestApi, ResponseType } from 'aws-cdk-lib/aws-apigateway';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';
import { Gateway, DomainProps } from '@diligentcorp/library-cdk-api-gateway';

interface ApiGatewayProps {
  readonly serviceName: string;
  readonly region: string;
  readonly description: string;
  readonly domainName: string;
  readonly subdomainName: string;
}

export class ApiGateway extends Construct {
  readonly restApi: RestApi;

  constructor(scope: Construct, id: string, props: ApiGatewayProps) {
    super(scope, id);

    const logGroup = new LogGroup(this, 'insightpulse-api-logs', {
      retention: RetentionDays.ONE_YEAR,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const customLogFormat = {
      requestId: AccessLogField.contextRequestId(),
      ip: AccessLogField.contextIdentitySourceIp(),
      user: AccessLogField.contextIdentityUser(),
      caller: AccessLogField.contextCallerAccountId(),
      requestTime: AccessLogField.contextRequestTime(),
      protocol: AccessLogField.contextProtocol(),
      httpMethod: AccessLogField.contextHttpMethod(),
      path: AccessLogField.contextPath(),
      resourcePath: AccessLogField.contextResourcePath(),
      status: AccessLogField.contextStatus(),
      integrationStatus: AccessLogField.contextIntegrationStatus(),
      responseLatency: AccessLogField.contextResponseLatency(),
      userAgent: AccessLogField.contextIdentityUserAgent(),
      responseLength: AccessLogField.contextResponseLength(),
      xTraceId: AccessLogField.contextXrayTraceId(),
      errors: {
        errorMessage: AccessLogField.contextErrorMessage(),
        integrationErrorMessage: AccessLogField.contextIntegrationErrorMessage(),
      },
    };

    const gateway = new Gateway(this, `${props.serviceName}-rest-api`, {
      name: props.serviceName,
      description: props.description,
      domainOptions: {
        domainName: props.domainName,
        subdomainName: props.subdomainName,
      } as DomainProps,
      vpcEndpoint: undefined,
      cdkRestApiProps: {
        deployOptions: { variables: { systemJwtAudience: props.serviceName } },
        cloudWatchRole: true,
      },
      accessLogGroup: logGroup,
      accessLogFormat: AccessLogFormat.custom(JSON.stringify(customLogFormat)),
    });

    this.restApi = gateway.restApi;
    this.restApi.applyRemovalPolicy(RemovalPolicy.DESTROY);
    [ResponseType.UNAUTHORIZED, ResponseType.ACCESS_DENIED].forEach((responseType: ResponseType) => {
      this.restApi.addGatewayResponse(`apiGatewayResponse-${responseType.responseType}`, {
        type: responseType,
        statusCode: '401',
        responseHeaders: {
          'Access-Control-Allow-Origin': 'method.request.header.origin',
          'Access-Control-Allow-Credentials': "'true'",
          'Access-Control-Allow-Headers': "'true'",
          'Access-Control-Expose-Headers': "'x-amzn-errortype'",
        },
      });
    });
  }
}
