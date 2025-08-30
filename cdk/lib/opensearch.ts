import { Construct } from 'constructs';
import { RemovalPolicy } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as opensearch from 'aws-cdk-lib/aws-opensearchservice';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';

export class BedrockOpensearchConstruct extends Construct {
  public readonly openSearchSecret: secretsmanager.ISecret;
  public readonly openSearchdomain: opensearch.Domain;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    // Import the existing secret
    this.openSearchSecret = secretsmanager.Secret.fromSecretNameV2(
      this,
      'ImportedOpenSearchSecret',
      'insightpulse/opensearch-bedrock/credential',
    );

    // OpenSearch domain
    this.openSearchdomain = new opensearch.Domain(this, 'BedrockOpenSearchDomain', {
      version: opensearch.EngineVersion.OPENSEARCH_2_11,
      domainName: 'insightpulse-insights',
      capacity: {
        dataNodeInstanceType: 't3.small.search',
      },
      ebs: {
        volumeSize: 10,
      },
      nodeToNodeEncryption: true,
      encryptionAtRest: { enabled: true },
      enforceHttps: true,
      fineGrainedAccessControl: {
        masterUserName: this.openSearchSecret.secretValueFromJson('username').toString(), // 👈 Use secret here
        masterUserPassword: this.openSearchSecret.secretValueFromJson('password'), // 👈 Use secret here
      },
      removalPolicy: RemovalPolicy.DESTROY,
      accessPolicies: [
        new iam.PolicyStatement({
          actions: ['es:*'],
          resources: ['*'],
          principals: [new iam.AnyPrincipal()],
        }),
      ],
    });
  }
}
