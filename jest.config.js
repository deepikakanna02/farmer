module.exports = {
    testEnvironment: 'node',
    roots: ['<rootDir>/tests'],
    setupFiles: ['<rootDir>/tests/helpers/env.js'],
    setupFilesAfterEnv: ['<rootDir>/tests/helpers/db.js'],
    testTimeout: 15000,
    collectCoverageFrom: ['app.js', '{config,controllers,middleware,models,routes,services,sockets,utils,validators}/**/*.js'],
    coverageThreshold: { global: { statements: 92, branches: 82, functions: 92, lines: 94 } }
};
