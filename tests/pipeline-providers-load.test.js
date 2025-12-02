const pipelineProvidersLoad = require('../pipeline-providers-load');
const path = require('path');

// Mock dependencies
jest.mock('@ventrue/recursive-require');
jest.mock('../dart-runtime');

const recursiveRequire = require('@ventrue/recursive-require');
const dartRuntime = require('../dart-runtime');

describe('Pipeline Providers Load', () => {
  const basePath = '/services';
  const dartPath = '/dartServices';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Basic functionality', () => {
    it('should return empty object for pipeline with no steps', () => {
      const pipeline = { steps: [] };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result).toEqual({});
    });

    it('should return object with step names as keys', () => {
      const mockProviders = { provider1: { default: jest.fn() } };
      recursiveRequire.mockReturnValue(mockProviders);

      const pipeline = {
        steps: [{ name: 'step1', provider: { name: 'provider1' } }],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result).toHaveProperty('step1');
    });

    it('should load providers for single step with provider', () => {
      const mockProviders = { handler1: jest.fn() };
      recursiveRequire.mockReturnValue(mockProviders);

      const pipeline = {
        steps: [{ name: 'validateStep', provider: { name: 'validator' } }],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.validateStep).toBeDefined();
      expect(recursiveRequire).toHaveBeenCalledWith(path.join(basePath, '/validator'));
    });

    it('should handle step without provider', () => {
      const pipeline = {
        steps: [{ name: 'step1' }],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result).toHaveProperty('step1');
      expect(result.step1).toEqual({});
    });
  });

  describe('Node provider loading', () => {
    it('should load Node providers using recursiveRequire', () => {
      const mockProviders = { validateData: jest.fn(), transformData: jest.fn() };
      recursiveRequire.mockReturnValue(mockProviders);

      const pipeline = {
        steps: [{ name: 'step1', provider: { name: 'dataProcessor' } }],
      };

      pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(recursiveRequire).toHaveBeenCalledWith(path.join(basePath, '/dataProcessor'));
    });

    it('should construct correct path for Node providers', () => {
      recursiveRequire.mockReturnValue({});

      const customBasePath = '/custom/services';
      const providerName = 'myProvider';
      const pipeline = {
        steps: [{ name: 'step1', provider: { name: providerName } }],
      };

      pipelineProvidersLoad(customBasePath, dartPath, pipeline);

      expect(recursiveRequire).toHaveBeenCalledWith(path.join(customBasePath, `/${providerName}`));
    });

    it('should use recursiveRequire result as providers', () => {
      const expectedProviders = {
        handler1: jest.fn(),
        handler2: jest.fn(),
        handler3: jest.fn(),
      };
      recursiveRequire.mockReturnValue(expectedProviders);

      const pipeline = {
        steps: [{ name: 'processStep', provider: { name: 'processor' } }],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.processStep).toEqual(expectedProviders);
    });

    it('should not use recursiveRequire for dart runtime providers', () => {
      dartRuntime.mockReturnValue(jest.fn());

      const pipeline = {
        steps: [
          {
            name: 'dartStep',
            provider: { name: 'dartProvider', decision: 'default' },
            runtime: 'dart',
          },
        ],
      };

      pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(recursiveRequire).not.toHaveBeenCalled();
      expect(dartRuntime).toHaveBeenCalled();
    });
  });

  describe('Dart provider loading', () => {
    it('should load Dart providers when runtime is dart', () => {
      const mockDartFn = jest.fn();
      dartRuntime.mockReturnValue(mockDartFn);

      const pipeline = {
        steps: [
          {
            name: 'dartStep',
            provider: { name: 'dartProvider', decision: 'default' },
            runtime: 'dart',
          },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(dartRuntime).toHaveBeenCalledWith(dartPath, 'dartProvider', 'default');
      expect(result.dartStep).toHaveProperty('dartProvider');
      expect(result.dartStep.dartProvider).toHaveProperty('default');
      expect(result.dartStep.dartProvider.default).toBe(mockDartFn);
    });

    it('should construct correct Dart provider structure', () => {
      const mockDartFn = jest.fn();
      dartRuntime.mockReturnValue(mockDartFn);

      const pipeline = {
        steps: [
          {
            name: 'myDartStep',
            provider: { name: 'myDartProvider', decision: 'strict' },
            runtime: 'dart',
          },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.myDartStep.myDartProvider.strict).toBe(mockDartFn);
    });

    it('should call dartRuntime with correct parameters', () => {
      dartRuntime.mockReturnValue(jest.fn());
      const customDartPath = '/custom/dart';

      const pipeline = {
        steps: [
          {
            name: 'step1',
            provider: { name: 'validator', decision: 'async' },
            runtime: 'dart',
          },
        ],
      };

      pipelineProvidersLoad(basePath, customDartPath, pipeline);

      expect(dartRuntime).toHaveBeenCalledWith(customDartPath, 'validator', 'async');
    });

    it('should handle multiple Dart steps', () => {
      dartRuntime.mockReturnValue(jest.fn());

      const pipeline = {
        steps: [
          {
            name: 'dartStep1',
            provider: { name: 'provider1', decision: 'default' },
            runtime: 'dart',
          },
          {
            name: 'dartStep2',
            provider: { name: 'provider2', decision: 'async' },
            runtime: 'dart',
          },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result).toHaveProperty('dartStep1');
      expect(result).toHaveProperty('dartStep2');
      expect(dartRuntime).toHaveBeenCalledTimes(2);
    });
  });

  describe('Parallel providers', () => {
    it('should load parallel providers for step', () => {
      recursiveRequire.mockReturnValue({
        parallelHandler1: jest.fn(),
        parallelHandler2: jest.fn(),
      });

      const pipeline = {
        steps: [
          {
            name: 'step1',
            parallelProviders: [{ name: 'parallel1' }, { name: 'parallel2' }],
          },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.step1).toBeDefined();
      expect(recursiveRequire).toHaveBeenCalledWith(path.join(basePath, '/parallel1'));
      expect(recursiveRequire).toHaveBeenCalledWith(path.join(basePath, '/parallel2'));
    });

    it('should merge multiple parallel providers', () => {
      const provider1 = { handler1: jest.fn() };
      const provider2 = { handler2: jest.fn() };
      recursiveRequire
        .mockReturnValueOnce(provider1)
        .mockReturnValueOnce(provider2);

      const pipeline = {
        steps: [
          {
            name: 'step1',
            parallelProviders: [{ name: 'provider1' }, { name: 'provider2' }],
          },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.step1).toEqual({
        handler1: provider1.handler1,
        handler2: provider2.handler2,
      });
    });

    it('should override parallel providers if step has both provider and parallelProviders', () => {
      const parallelProvider = { parallelHandler: jest.fn() };
      recursiveRequire.mockReturnValue(parallelProvider);

      const pipeline = {
        steps: [
          {
            name: 'step1',
            provider: { name: 'mainProvider' },
            parallelProviders: [{ name: 'parallelProvider1' }],
          },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      // parallelProviders should override provider
      expect(result.step1).toEqual(parallelProvider);
    });

    it('should handle multiple parallel providers in sequence', () => {
      const mockProviders1 = { handler1: jest.fn() };
      const mockProviders2 = { handler2: jest.fn() };
      const mockProviders3 = { handler3: jest.fn() };

      recursiveRequire
        .mockReturnValueOnce(mockProviders1)
        .mockReturnValueOnce(mockProviders2)
        .mockReturnValueOnce(mockProviders3);

      const pipeline = {
        steps: [
          {
            name: 'parallelStep',
            parallelProviders: [
              { name: 'provider1' },
              { name: 'provider2' },
              { name: 'provider3' },
            ],
          },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.parallelStep).toEqual({
        handler1: mockProviders1.handler1,
        handler2: mockProviders2.handler2,
        handler3: mockProviders3.handler3,
      });
    });
  });

  describe('Multiple steps processing', () => {
    it('should process multiple steps with different providers', () => {
      recursiveRequire
        .mockReturnValueOnce({ step1Handler: jest.fn() })
        .mockReturnValueOnce({ step2Handler: jest.fn() });

      const pipeline = {
        steps: [
          { name: 'validateStep', provider: { name: 'validator' } },
          { name: 'processStep', provider: { name: 'processor' } },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result).toHaveProperty('validateStep');
      expect(result).toHaveProperty('processStep');
      expect(recursiveRequire).toHaveBeenCalledTimes(2);
    });

    it('should maintain separate provider namespaces per step', () => {
      const mockProviders = { handler: jest.fn() };
      recursiveRequire.mockReturnValue(mockProviders);

      const pipeline = {
        steps: [
          { name: 'step1', provider: { name: 'provider' } },
          { name: 'step2', provider: { name: 'provider' } },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.step1).toEqual(mockProviders);
      expect(result.step2).toEqual(mockProviders);
      expect(result.step1).toEqual(result.step2); // Same providers
    });

    it('should handle mixed step types (with provider, without provider, with parallelProviders)', () => {
      const provider1 = { handler1: jest.fn() };
      const provider2 = { handler2: jest.fn() };
      recursiveRequire
        .mockReturnValueOnce(provider1)
        .mockReturnValueOnce(provider2);

      const pipeline = {
        steps: [
          { name: 'stepWithProvider', provider: { name: 'provider1' } },
          { name: 'stepWithoutProvider' },
          { name: 'stepWithParallel', parallelProviders: [{ name: 'provider2' }] },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.stepWithProvider).toEqual(provider1);
      expect(result.stepWithoutProvider).toEqual({});
      expect(result.stepWithParallel).toEqual(provider2);
    });

    it('should process steps in order and accumulate results', () => {
      const callOrder = [];
      recursiveRequire.mockImplementation((p) => {
        callOrder.push(p);
        return {};
      });

      const pipeline = {
        steps: [
          { name: 'step1', provider: { name: 'provider1' } },
          { name: 'step2', provider: { name: 'provider2' } },
          { name: 'step3', provider: { name: 'provider3' } },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(Object.keys(result)).toEqual(['step1', 'step2', 'step3']);
      expect(callOrder.length).toBe(3);
    });
  });

  describe('Complex scenarios', () => {
    it('should handle pipeline with mix of Node and Dart providers', () => {
      const nodeProviders = { nodeHandler: jest.fn() };
      dartRuntime.mockReturnValue(jest.fn());
      recursiveRequire.mockReturnValue(nodeProviders);

      const pipeline = {
        steps: [
          { name: 'nodeStep', provider: { name: 'nodeProvider' } },
          {
            name: 'dartStep',
            provider: { name: 'dartProvider', decision: 'default' },
            runtime: 'dart',
          },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.nodeStep).toEqual(nodeProviders);
      expect(result.dartStep).toHaveProperty('dartProvider');
      expect(recursiveRequire).toHaveBeenCalledTimes(1);
      expect(dartRuntime).toHaveBeenCalledTimes(1);
    });

    it('should handle complex pipeline with providers, parallelProviders, and steps without providers', () => {
      const provider1 = { handler1: jest.fn() };
      const provider2 = { handler2: jest.fn() };
      const provider3 = { handler3: jest.fn() };

      recursiveRequire
        .mockReturnValueOnce(provider1)
        .mockReturnValueOnce(provider2)
        .mockReturnValueOnce(provider3);

      const pipeline = {
        steps: [
          { name: 'validation', provider: { name: 'validator' } },
          { name: 'check' }, // No provider
          { name: 'parallel', parallelProviders: [{ name: 'enricher1' }, { name: 'enricher2' }] },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.validation).toEqual(provider1);
      expect(result.check).toEqual({});
      expect(result.parallel).toEqual({
        handler2: provider2.handler2,
        handler3: provider3.handler3,
      });
    });

    it('should handle deeply nested provider structures', () => {
      const complexProviders = {
        service1: {
          method1: jest.fn(),
          method2: { nested: jest.fn() },
        },
        service2: {
          asyncHandler: jest.fn(),
        },
      };
      recursiveRequire.mockReturnValue(complexProviders);

      const pipeline = {
        steps: [{ name: 'complexStep', provider: { name: 'complexProvider' } }],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.complexStep.service1.method1).toBeDefined();
      expect(result.complexStep.service1.method2.nested).toBeDefined();
    });
  });

  describe('Path handling', () => {
    it('should use path.join for constructing provider paths', () => {
      recursiveRequire.mockReturnValue({});

      const pipeline = {
        steps: [{ name: 'step1', provider: { name: 'provider1' } }],
      };

      pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(recursiveRequire).toHaveBeenCalledWith(path.join(basePath, '/provider1'));
    });

    it('should handle various basePath formats', () => {
      recursiveRequire.mockReturnValue({});

      const testPaths = ['/services', '/opt/services', 'services', './services'];

      testPaths.forEach((testPath) => {
        jest.clearAllMocks();
        recursiveRequire.mockReturnValue({});

        const pipeline = {
          steps: [{ name: 'step1', provider: { name: 'provider' } }],
        };

        pipelineProvidersLoad(testPath, dartPath, pipeline);

        expect(recursiveRequire).toHaveBeenCalledWith(path.join(testPath, '/provider'));
      });
    });

    it('should construct correct paths for parallel providers', () => {
      recursiveRequire.mockReturnValue({});

      const pipeline = {
        steps: [
          {
            name: 'parallelStep',
            parallelProviders: [{ name: 'provider1' }, { name: 'provider2' }],
          },
        ],
      };

      pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(recursiveRequire).toHaveBeenNthCalledWith(1, path.join(basePath, '/provider1'));
      expect(recursiveRequire).toHaveBeenNthCalledWith(2, path.join(basePath, '/provider2'));
    });
  });

  describe('Edge cases', () => {
    it('should handle step with empty parallelProviders array', () => {
      const pipeline = {
        steps: [{ name: 'step1', parallelProviders: [] }],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.step1).toBeDefined();
      expect(recursiveRequire).not.toHaveBeenCalled();
    });

    it('should handle provider name with special characters', () => {
      recursiveRequire.mockReturnValue({});

      const pipeline = {
        steps: [
          { name: 'step1', provider: { name: 'my-provider_v2.service' } },
        ],
      };

      pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(recursiveRequire).toHaveBeenCalledWith(
        path.join(basePath, '/my-provider_v2.service')
      );
    });

    it('should handle step name with special characters', () => {
      recursiveRequire.mockReturnValue({});

      const pipeline = {
        steps: [
          { name: 'my-step_v2.process', provider: { name: 'provider' } },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      const stepName = 'my-step_v2.process';
      expect(result[stepName]).toBeDefined();
    });

    it('should handle provider decision with special values', () => {
      dartRuntime.mockReturnValue(jest.fn());

      const pipeline = {
        steps: [
          {
            name: 'step1',
            provider: { name: 'dartProvider', decision: 'async-with-timeout_v2' },
            runtime: 'dart',
          },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(dartRuntime).toHaveBeenCalledWith(dartPath, 'dartProvider', 'async-with-timeout_v2');
    });

    it('should handle very long provider names', () => {
      recursiveRequire.mockReturnValue({});
      const longProviderName = 'a'.repeat(100);

      const pipeline = {
        steps: [
          { name: 'step1', provider: { name: longProviderName } },
        ],
      };

      pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(recursiveRequire).toHaveBeenCalledWith(path.join(basePath, `/${longProviderName}`));
    });

    it('should handle empty provider object in step', () => {
      const pipeline = {
        steps: [
          { name: 'step1', provider: {} },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(result.step1).toBeDefined();
    });
  });

  describe('Return value structure', () => {
    it('should return a plain object', () => {
      recursiveRequire.mockReturnValue({});

      const pipeline = {
        steps: [{ name: 'step1', provider: { name: 'provider1' } }],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(typeof result).toBe('object');
      expect(Array.isArray(result)).toBe(false);
    });

    it('should maintain order of steps in result object', () => {
      recursiveRequire.mockReturnValue({});

      const pipeline = {
        steps: [
          { name: 'step1', provider: { name: 'provider1' } },
          { name: 'step2', provider: { name: 'provider2' } },
          { name: 'step3', provider: { name: 'provider3' } },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(Object.keys(result)).toEqual(['step1', 'step2', 'step3']);
    });

    it('should not mutate input pipeline object', () => {
      recursiveRequire.mockReturnValue({});

      const pipeline = {
        steps: [{ name: 'step1', provider: { name: 'provider1' } }],
      };
      const pipelineClone = JSON.parse(JSON.stringify(pipeline));

      pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(pipeline).toEqual(pipelineClone);
    });
  });

  describe('Provider priority and merging', () => {
    it('should prioritize parallelProviders over provider in same step', () => {
      const providerHandlers = { provider: jest.fn() };
      const parallelHandlers = { parallel: jest.fn() };

      recursiveRequire
        .mockReturnValueOnce(providerHandlers)
        .mockReturnValueOnce(parallelHandlers);

      const pipeline = {
        steps: [
          {
            name: 'step1',
            provider: { name: 'mainProvider' },
            parallelProviders: [{ name: 'parallelProvider' }],
          },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      // parallelProviders should replace provider's result
      expect(result.step1).toEqual(parallelHandlers);
      expect(result.step1).not.toHaveProperty('provider');
    });

    it('should merge multiple parallel provider results correctly', () => {
      const handlers1 = { handler1: jest.fn() };
      const handlers2 = { handler2: jest.fn() };
      const handlers3 = { handler3: jest.fn() };

      recursiveRequire
        .mockReturnValueOnce(handlers1)
        .mockReturnValueOnce(handlers2)
        .mockReturnValueOnce(handlers3);

      const pipeline = {
        steps: [
          {
            name: 'step1',
            parallelProviders: [
              { name: 'provider1' },
              { name: 'provider2' },
              { name: 'provider3' },
            ],
          },
        ],
      };

      const result = pipelineProvidersLoad(basePath, dartPath, pipeline);

      expect(Object.keys(result.step1)).toEqual(['handler1', 'handler2', 'handler3']);
    });
  });

  describe('Function parameters and arguments', () => {
    it('should accept three parameters: basePath, dartPath, and pipeline', () => {
      recursiveRequire.mockReturnValue({});

      const pipeline = { steps: [] };

      expect(() => {
        pipelineProvidersLoad(basePath, dartPath, pipeline);
      }).not.toThrow();
    });

    it('should use all three parameters correctly', () => {
      const customBasePath = '/custom/services';
      const customDartPath = '/custom/dart';
      dartRuntime.mockReturnValue(jest.fn());
      recursiveRequire.mockReturnValue({});

      const pipeline = {
        steps: [
          { name: 'nodeStep', provider: { name: 'nodeProvider' } },
          {
            name: 'dartStep',
            provider: { name: 'dartProvider', decision: 'default' },
            runtime: 'dart',
          },
        ],
      };

      pipelineProvidersLoad(customBasePath, customDartPath, pipeline);

      expect(recursiveRequire).toHaveBeenCalledWith(
        path.join(customBasePath, '/nodeProvider')
      );
      expect(dartRuntime).toHaveBeenCalledWith(customDartPath, 'dartProvider', 'default');
    });
  });
});
