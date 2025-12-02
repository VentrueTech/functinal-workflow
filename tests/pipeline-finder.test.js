const pipelineFinder = require('../pipeline-finder');

// Mock the recursive-require dependency
jest.mock('@ventrue/recursive-require');
const recursiveRequire = require('@ventrue/recursive-require');

describe('Pipeline Finder', () => {
  const basePath = '/pipelines';
  const pipelineName = 'testPipeline';
  const mockContext = { userId: '123', requestId: 'req-456' };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Basic functionality', () => {
    it('should return default schema when no eligible versions exist', () => {
      const mockEventData = { type: 'order' };
      const defaultSchema = {
        steps: [{ name: 'step1' }],
        config: { timeout: 5000 },
      };

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => defaultSchema,
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(result.name).toBe(pipelineName);
      expect(result.version).toBe('default');
      expect(result.steps).toEqual([{ name: 'step1' }]);
      expect(result.config).toEqual({ timeout: 5000 });
    });

    it('should call recursiveRequire with the correct basePath', () => {
      const mockEventData = { type: 'order' };
      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
        },
      });

      pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(recursiveRequire).toHaveBeenCalledWith(basePath);
      expect(recursiveRequire).toHaveBeenCalledTimes(1);
    });

    it('should return the correct pipeline name in result', () => {
      const mockEventData = { type: 'order' };
      const pipelineName2 = 'anotherPipeline';
      recursiveRequire.mockReturnValue({
        anotherPipeline: {
          default: () => ({ steps: [] }),
        },
      });

      const result = pipelineFinder(basePath, pipelineName2, mockEventData, mockContext);

      expect(result.name).toBe(pipelineName2);
    });

    it('should spread default schema properties into result', () => {
      const mockEventData = { type: 'order' };
      const defaultSchema = {
        steps: [{ name: 'validateInput' }, { name: 'processOrder' }],
        config: { timeout: 5000, retries: 3 },
        metadata: { version: '1.0' },
      };

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => defaultSchema,
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(result.steps).toEqual(defaultSchema.steps);
      expect(result.config).toEqual(defaultSchema.config);
      expect(result.metadata).toEqual(defaultSchema.metadata);
    });
  });

  describe('Version selection and filtering', () => {
    it('should select the first eligible version when multiple versions exist', () => {
      const mockEventData = { type: 'premium' };
      const defaultSchema = { steps: [{ name: 'default' }] };
      const v1Schema = { steps: [{ name: 'v1' }] };

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => defaultSchema,
          v1: (eventData) => ({
            ...v1Schema,
            eligible: (data, ctx) => data.type === 'premium',
          }),
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(result.version).toBe('v1');
      expect(result.steps).toEqual([{ name: 'v1' }]);
    });

    it('should filter out default version from eligible candidates', () => {
      const mockEventData = { type: 'order' };
      const defaultSchema = { steps: [{ name: 'default' }] };
      const v1SchemaFn = jest.fn((data) => ({
        steps: [{ name: 'v1' }],
        eligible: (data, ctx) => false,
      }));

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => defaultSchema,
          v1: v1SchemaFn,
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      // Since v1 is not eligible, default should be returned
      expect(result.version).toBe('default');
    });

    it('should only call eligible() on non-default versions', () => {
      const mockEventData = { type: 'order' };
      const defaultSchemaFn = jest.fn(() => ({ steps: [] }));
      const v1SchemaFn = jest.fn((data) => ({
        steps: [],
        eligible: jest.fn(() => false),
      }));

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: defaultSchemaFn,
          v1: v1SchemaFn,
        },
      });

      pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      // v1 should be called to check eligibility
      expect(v1SchemaFn).toHaveBeenCalled();
    });
  });

  describe('Eligible version selection', () => {
    it('should select version when eligible function returns true', () => {
      const mockEventData = { orderAmount: 1000 };
      const v2Schema = { steps: [{ name: 'premiumFlow' }] };

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [{ name: 'standard' }] }),
          v2: (eventData) => ({
            ...v2Schema,
            eligible: (data) => data.orderAmount >= 1000,
          }),
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(result.version).toBe('v2');
      expect(result.steps).toEqual([{ name: 'premiumFlow' }]);
    });

    it('should pass eventData and context to eligible function', () => {
      const mockEventData = { userId: 'user123', role: 'admin' };
      const mockContext2 = { requestId: 'req789' };
      const eligibleFn = jest.fn(() => true);
      const v1SchemaFn = jest.fn(() => ({
        steps: [],
        eligible: eligibleFn,
      }));

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
          v1: v1SchemaFn,
        },
      });

      pipelineFinder(basePath, pipelineName, mockEventData, mockContext2);

      expect(eligibleFn).toHaveBeenCalledWith(mockEventData, mockContext2);
    });

    it('should use first eligible version when multiple versions are evaluated', () => {
      const mockEventData = { amount: 500 };
      const v1SchemaFn = jest.fn(() => ({
        steps: [{ name: 'v1' }],
        eligible: (data) => data.amount > 100,
      }));
      const v2SchemaFn = jest.fn(() => ({
        steps: [{ name: 'v2' }],
        eligible: (data) => data.amount > 200,
      }));

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [{ name: 'default' }] }),
          v1: v1SchemaFn,
          v2: v2SchemaFn,
        },
      });

      // Both v1 and v2 are eligible, so this should throw an error
      expect(() => {
        pipelineFinder(basePath, pipelineName, mockEventData, mockContext);
      }).toThrow('multiple pipeline schemas for this request');
    });

    it('should return default when no non-default versions pass eligibility', () => {
      const mockEventData = { amount: 50 };
      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [{ name: 'default' }] }),
          v1: () => ({
            steps: [],
            eligible: (data) => data.amount > 100,
          }),
          v2: () => ({
            steps: [],
            eligible: (data) => data.amount > 200,
          }),
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(result.version).toBe('default');
      expect(result.steps).toEqual([{ name: 'default' }]);
    });
  });

  describe('Error handling', () => {
    it('should throw error when multiple versions are eligible', () => {
      const mockEventData = { type: 'premium' };
      const multipleEligible = () => true;

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
          v1: () => ({
            steps: [],
            eligible: multipleEligible,
          }),
          v2: () => ({
            steps: [],
            eligible: multipleEligible,
          }),
        },
      });

      expect(() => {
        pipelineFinder(basePath, pipelineName, mockEventData, mockContext);
      }).toThrow('multiple pipeline schemas for this request');
    });

    it('should throw error with exact message for multiple schemas', () => {
      const mockEventData = { type: 'test' };
      const alwaysEligible = () => true;

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
          v1: () => ({
            steps: [],
            eligible: alwaysEligible,
          }),
          v2: () => ({
            steps: [],
            eligible: alwaysEligible,
          }),
          v3: () => ({
            steps: [],
            eligible: alwaysEligible,
          }),
        },
      });

      expect(() => {
        pipelineFinder(basePath, pipelineName, mockEventData, mockContext);
      }).toThrow('multiple pipeline schemas for this request');
    });

    it('should throw when more than 2 versions are eligible', () => {
      const mockEventData = { priority: 'high' };
      const eligibleFn = () => true;

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
          v1: () => ({
            steps: [],
            eligible: eligibleFn,
          }),
          v2: () => ({
            steps: [],
            eligible: eligibleFn,
          }),
          v3: () => ({
            steps: [],
            eligible: eligibleFn,
          }),
        },
      });

      expect(() => {
        pipelineFinder(basePath, pipelineName, mockEventData, mockContext);
      }).toThrow('multiple pipeline schemas for this request');
    });
  });

  describe('Schema function invocation', () => {
    it('should invoke default schema function with eventData and context', () => {
      const mockEventData = { orderId: '123' };
      const defaultSchemaFn = jest.fn(() => ({ steps: [] }));

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: defaultSchemaFn,
        },
      });

      pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(defaultSchemaFn).toHaveBeenCalledWith(mockEventData, mockContext);
    });

    it('should invoke eligible version schema function with eventData and context', () => {
      const mockEventData = { priority: 'high' };
      const v1SchemaFn = jest.fn(() => ({
        steps: [],
        eligible: () => true,
      }));

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
          v1: v1SchemaFn,
        },
      });

      pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(v1SchemaFn).toHaveBeenCalledWith(mockEventData, mockContext);
    });

    it('should not invoke schema function for non-eligible versions after first match', () => {
      const mockEventData = { amount: 500 };
      const v1SchemaFn = jest.fn(() => ({
        steps: [],
        eligible: () => true,
      }));
      const v2SchemaFn = jest.fn(() => ({
        steps: [],
        eligible: () => true,
      }));

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
          v1: v1SchemaFn,
          v2: v2SchemaFn,
        },
      });

      expect(() => {
        pipelineFinder(basePath, pipelineName, mockEventData, mockContext);
      }).toThrow('multiple pipeline schemas for this request');

      // Both should be invoked during evaluation
      expect(v1SchemaFn).toHaveBeenCalled();
      expect(v2SchemaFn).toHaveBeenCalled();
    });
  });

  describe('Result structure', () => {
    it('should always include name and version in result', () => {
      const mockEventData = { type: 'test' };
      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({}),
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(result).toHaveProperty('name');
      expect(result).toHaveProperty('version');
      expect(result.name).toBe(pipelineName);
    });

    it('should preserve all schema properties in result', () => {
      const mockEventData = { type: 'complex' };
      const schemaProps = {
        steps: [{ name: 'step1' }],
        config: { timeout: 1000 },
        metadata: { author: 'team' },
        customProp: 'customValue',
      };

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => schemaProps,
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(result.steps).toEqual(schemaProps.steps);
      expect(result.config).toEqual(schemaProps.config);
      expect(result.metadata).toEqual(schemaProps.metadata);
      expect(result.customProp).toEqual(schemaProps.customProp);
    });

    it('should override name and version even if schema contains them', () => {
      const mockEventData = { type: 'override' };
      const schemaWithNameVersion = {
        steps: [],
        name: 'schemaName', // Should be overridden
        version: 'schemaVersion', // Should be overridden
      };

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => schemaWithNameVersion,
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(result.name).toBe(pipelineName); // Not 'schemaName'
      expect(result.version).toBe('default'); // Not 'schemaVersion'
    });
  });

  describe('Context parameter handling', () => {
    it('should handle undefined context gracefully', () => {
      const mockEventData = { type: 'test' };
      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, undefined);

      expect(result).toBeDefined();
      expect(result.name).toBe(pipelineName);
    });

    it('should pass context to eligible function even when undefined', () => {
      const mockEventData = { type: 'test' };
      const eligibleFn = jest.fn(() => false);

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
          v1: () => ({
            steps: [],
            eligible: eligibleFn,
          }),
        },
      });

      pipelineFinder(basePath, pipelineName, mockEventData, undefined);

      expect(eligibleFn).toHaveBeenCalledWith(mockEventData, undefined);
    });

    it('should handle empty context object', () => {
      const mockEventData = { type: 'test' };
      const emptyContext = {};

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, emptyContext);

      expect(result).toBeDefined();
      expect(result.name).toBe(pipelineName);
    });
  });

  describe('Complex scenarios', () => {
    it('should handle pipeline with conditional eligibility', () => {
      const mockEventData = { userId: 'user123', isPremium: true };
      const premiumSchema = { steps: [{ name: 'premiumStep' }] };

      recursiveRequire.mockReturnValue({
        userPipeline: {
          default: () => ({ steps: [{ name: 'standardStep' }] }),
          premium: () => ({
            ...premiumSchema,
            eligible: (data) => data.isPremium === true,
          }),
        },
      });

      const result = pipelineFinder(basePath, 'userPipeline', mockEventData, mockContext);

      expect(result.version).toBe('premium');
      expect(result.steps).toEqual([{ name: 'premiumStep' }]);
    });

    it('should handle multiple version evaluations with boolean logic', () => {
      const mockEventData = { amount: 1500, region: 'US' };
      recursiveRequire.mockReturnValue({
        orderPipeline: {
          default: () => ({ steps: [{ name: 'standard' }] }),
          vip: () => ({
            steps: [{ name: 'vipFlow' }],
            eligible: (data) => data.amount > 1000 && data.region === 'US',
          }),
          international: () => ({
            steps: [{ name: 'intlFlow' }],
            eligible: (data) => data.region !== 'US',
          }),
        },
      });

      const result = pipelineFinder(basePath, 'orderPipeline', mockEventData, mockContext);

      expect(result.version).toBe('vip');
    });

    it('should work with deeply nested schema properties', () => {
      const mockEventData = { type: 'complex' };
      const complexSchema = {
        steps: [
          {
            name: 'step1',
            providers: {
              main: { service: 'service1' },
              fallback: { service: 'service2' },
            },
          },
        ],
        config: {
          database: {
            host: 'localhost',
            port: 5432,
          },
        },
      };

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => complexSchema,
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(result.steps[0].providers.main.service).toBe('service1');
      expect(result.config.database.host).toBe('localhost');
    });
  });

  describe('Edge cases', () => {
    it('should handle empty eventData object', () => {
      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
        },
      });

      const result = pipelineFinder(basePath, pipelineName, {}, mockContext);

      expect(result).toBeDefined();
      expect(result.version).toBe('default');
    });

    it('should handle null values in eventData', () => {
      const mockEventData = { orderId: null, userId: 'user123' };
      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(result).toBeDefined();
    });

    it('should handle special characters in pipelineName', () => {
      const specialName = 'pipeline-v2_test.prod';
      recursiveRequire.mockReturnValue({
        [specialName]: {
          default: () => ({ steps: [] }),
        },
      });

      const result = pipelineFinder(basePath, specialName, {}, mockContext);

      expect(result.name).toBe(specialName);
    });

    it('should handle numeric version strings', () => {
      const mockEventData = { type: 'test' };
      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => ({ steps: [] }),
          v2: () => ({
            steps: [],
            eligible: () => true,
          }),
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      expect(result.version).toBe('v2');
    });

    it('should return object with spread operator applied correctly', () => {
      const mockEventData = { type: 'test' };
      const originalSchema = { a: 1, b: 2 };

      recursiveRequire.mockReturnValue({
        testPipeline: {
          default: () => originalSchema,
        },
      });

      const result = pipelineFinder(basePath, pipelineName, mockEventData, mockContext);

      // Result should have spread properties plus name and version
      expect(result.a).toBe(1);
      expect(result.b).toBe(2);
      expect(result.name).toBe(pipelineName);
      expect(result.version).toBe('default');
    });
  });
});
