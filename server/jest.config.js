export default {
  testEnvironment: "node",
  roots: ["<rootDir>/test"],
  transform: {},
  setupFiles: ["<rootDir>/test/helpers/setupEnv.js"],
  clearMocks: true,
  // test/isolation/ usa MySQL real: corre aparte con `npm run test:isolation` (jest.isolation.config.js).
  testPathIgnorePatterns: ["/node_modules/", "<rootDir>/test/isolation/"],
};
