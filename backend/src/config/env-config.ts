import dotenvFlow from 'dotenv-flow';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Get the project root directory (3 levels up from config folder)
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..', '..');
dotenvFlow.config({ path: projectRoot });

function getEnvVar(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing env variable ${key}`);
  }
  return value;
}

function getEnvNumVar(key: string): number {
  const value = getEnvVar(key);
  const numValue = Number(value);
  if (isNaN(numValue)) {
    throw new Error(`Env variable ${key} is not a valid number`);
  }
  return numValue;
}

export const ENV = {
  NODE_ENV: getEnvVar('NODE_ENV'),
  DATABASE_URL: getEnvVar('DATABASE_URL'),
  PORT: getEnvNumVar('PORT'),
  GOOGLE_API_KEY: getEnvVar('GOOGLE_API_KEY'),
  PINECONE_API_KEY: getEnvVar('PINECONE_API_KEY'),
  PINECONE_HOST_NAME: getEnvVar('PINECONE_HOST_NAME'),
  PINECONE_INDEX_HOST: getEnvVar('PINECONE_INDEX_HOST'),
  AUTH0_DOMAIN: getEnvVar('AUTH0_DOMAIN'),
  AUTH0_AUDIENCE: getEnvVar('AUTH0_AUDIENCE'),
  HUGGING_FACE_API: getEnvVar('HUGGING_FACE_API'),
  OPENAI_API: getEnvVar('OPENAI_API'),
  AWS_REGION: getEnvVar('AWS_REGION'),
  AWS_S3_ACCESS_KEY_ID: getEnvVar('AWS_S3_ACCESS_KEY_ID'),
  AWS_S3_SECRET_ACCESS_KEY: getEnvVar('AWS_S3_SECRET_ACCESS_KEY'),
  AWS_S3_BUCKET_NAME: getEnvVar('AWS_S3_BUCKET_NAME'),
  MURF_API_KEY: getEnvVar('MURF_API_KEY'),
  //GOOGLE_TTS_API_KEY: getEnvVar('GOOGLE_TTS_API_KEY'),
  MURF_PODCAST_API_KEY: getEnvVar('MURF_PODCAST_API_KEY')
};
