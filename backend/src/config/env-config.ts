import dotenvFlow from 'dotenv-flow';

dotenvFlow.config();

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
  PORT: getEnvNumVar('PORT')
};
