import pino from 'pino';
import { Client } from '@opensearch-project/opensearch';
import { getCredentials } from './helper';
import { traceMethod } from '../sdk/index';

export const searchInOpenSearch = traceMethod(
  'searchInOpenSearch',
  async (queryText: string, queryType: string, logger: pino.Logger) => {
    const { username, password } = await getCredentials();

    const client = new Client({
      node: process.env.OPENSEARCH_ENDPOINT,
      auth: { username, password },
    });

    let query;
    switch (queryType) {
      case 'exact':
        query = {
          bool: {
            should: [{ term: { 'prompt.keyword': queryText } }, { term: { 'response.keyword': queryText } }],
          },
        };
        break;
      case 'phrase':
        query = {
          bool: {
            should: [{ match_phrase: { prompt: queryText } }, { match_phrase: { response: queryText } }],
          },
        };
        break;
      case 'fuzzy':
        query = {
          bool: {
            should: [
              { match: { prompt: { query: queryText, fuzziness: 'AUTO' } } },
              { match: { response: { query: queryText, fuzziness: 'AUTO' } } },
            ],
          },
        };
        break;
      default:
        query = {
          multi_match: {
            query: queryText,
            fields: ['prompt', 'response'],
          },
        };
    }

    const result = await client.search({
      index: 'insightpulse-logs',
      body: {
        query,
        size: 1,
      },
    });

    const hits = result.body.hits.hits;
    const data = hits.map((hit) => hit._source);
    logger.info('Search results:', { data });

    return { data };
  },
);
