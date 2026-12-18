// Runs before every test file: a fixed, safe configuration. Nothing here is a real secret.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_ACCESS_SECRET = 'integration-tests-only-integration-tests-only';
process.env.COOKIE_SECURE = 'false';
process.env.CORS_ALLOWED_ORIGINS = '';
process.env.SWAGGER_ENABLED = 'false';
process.env.LOG_LEVEL = 'silent';
// Rate limiting would make tests order-dependent; it is exercised by its own test.
process.env.RATE_LIMIT_ENABLED = 'false';
