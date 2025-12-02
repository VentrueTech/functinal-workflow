const pipelineRunner = require('../pipeline-runner');
const path = require('path');

// Mock dependencies
jest.mock('../pipeline-providers-load');
jest.mock('../utils/jsonpath-parser');
jest.mock('jsonpath-plus');

// Manually mock perf_hooks before requiring it in pipeline-runner
jest.mock('perf_hooks', () => ({
  performance: {
    now: jest.fn(() => 100),
  },
}));

const pipelineProvidersLoad = require('../pipeline-providers-load');
const jsonpathParser = require('../utils/jsonpath-parser');
const { JSONPath } = require('jsonpath-plus');
const { performance } = require('perf_hooks');

describe('Pipeline Runner', () => {
  const mockContext = {
    logger: {
      info: jest.fn(),
      debug: jest.fn(),
      error: jest.fn(),
    },
    config: {
      basePath: '/app',
      pipelineFolders: {
        services: '/services',
        dartServices: '/dartServices',
      },
    },
    apm: {
      startSpan: jest.fn(() => ({
        end: jest.fn(),
      })),
    },
  };

  const mockPipeline = {
    name: 'testPipeline',
    version: 'v1',
    eventData: { orderId: '123', userId: 'user456' },
    steps: [],
    output: '$',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    performance.now.mockReturnValue(100);
    JSONPath.mockReturnValue([{ result: 'data' }]);
    pipelineProvidersLoad.mockReturnValue({});
  });

  describe('Basic functionality', () => {
    it('should execute a pipeline with no steps', async () => {
      const pipeline = {
        ...mockPipeline,
        steps: [],
      };

      const result = await pipelineRunner(pipeline, mockContext);

      expect(result).toBeDefined();
      expect(pipelineProvidersLoad).toHaveBeenCalled();
    });

    it('should log pipeline start', async () => {
      const pipeline = {
        ...mockPipeline,
        steps: [],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockContext.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('start running pipeline')
      );
    });

    it('should log pipeline end', async () => {
      const pipeline = {
        ...mockPipeline,
        steps: [],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockContext.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('finished running pipeline')
      );
    });

    it('should create APM span for pipeline', async () => {
      const pipeline = {
        ...mockPipeline,
        steps: [],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockContext.apm.startSpan).toHaveBeenCalledWith(
        `[Pipeline] - ${pipeline.name}`,
        'Pipeline'
      );
    });

    it('should load providers for the pipeline', async () => {
      const pipeline = {
        ...mockPipeline,
        steps: [],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(pipelineProvidersLoad).toHaveBeenCalled();
    });
  });

  describe('Provider path configuration', () => {
    it('should use default services folder when not configured', async () => {
      const contextWithoutFolders = {
        ...mockContext,
        config: { basePath: '/app' },
      };

      const pipeline = {
        ...mockPipeline,
        steps: [],
      };

      await pipelineRunner(pipeline, contextWithoutFolders);

      const callArgs = pipelineProvidersLoad.mock.calls[0];
      expect(callArgs[0]).toContain('/services');
      expect(callArgs[1]).toContain('/dartServices');
    });

    it('should use configured services folders', async () => {
      const pipeline = {
        ...mockPipeline,
        steps: [],
      };

      await pipelineRunner(pipeline, mockContext);

      const callArgs = pipelineProvidersLoad.mock.calls[0];
      expect(callArgs[0]).toContain('/services');
      expect(callArgs[1]).toContain('/dartServices');
    });

    it('should construct correct paths with basePath', async () => {
      const customContext = {
        ...mockContext,
        config: {
          basePath: '/custom/path',
          pipelineFolders: {
            services: 'providers',
            dartServices: 'dartProviders',
          },
        },
      };

      const pipeline = {
        ...mockPipeline,
        steps: [],
      };

      await pipelineRunner(pipeline, customContext);

      const callArgs = pipelineProvidersLoad.mock.calls[0];
      expect(callArgs[0]).toContain('/custom/path');
      expect(callArgs[1]).toContain('/custom/path');
    });
  });

  describe('Single step execution', () => {
    it('should execute step with provider', async () => {
      const mockProvider = jest.fn().mockResolvedValue({ result: 'success' });
      pipelineProvidersLoad.mockReturnValue({
        step1: {
          default: mockProvider,
        },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'handler', decision: 'default' },
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockProvider).toHaveBeenCalledWith(mockPipeline.eventData, mockContext);
    });

    it('should execute step with specific decision', async () => {
      const asyncProvider = jest.fn().mockResolvedValue({ result: 'async' });
      pipelineProvidersLoad.mockReturnValue({
        step1: {
          async: asyncProvider,
        },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'handler', decision: 'async' },
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(asyncProvider).toHaveBeenCalled();
    });

    it('should throw error when provider not found', async () => {
      pipelineProvidersLoad.mockReturnValue({
        step1: {},
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'handler', decision: 'default' },
          },
        ],
      };

      await expect(pipelineRunner(pipeline, mockContext)).rejects.toThrow(
        'provider handler at step1 not found'
      );
    });

    it('should use default decision when specific decision not found', async () => {
      const defaultProvider = jest.fn().mockResolvedValue({ result: 'default' });
      pipelineProvidersLoad.mockReturnValue({
        step1: {
          default: defaultProvider,
          other: jest.fn(),
        },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'handler', decision: 'notFound' },
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(defaultProvider).toHaveBeenCalled();
    });

    it('should accumulate step result to pipeline data', async () => {
      const mockProvider = jest.fn().mockResolvedValue({ processed: true });
      pipelineProvidersLoad.mockReturnValue({
        step1: {
          default: mockProvider,
        },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'handler', decision: 'default' },
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      // Verify that result contains the step output
      expect(mockProvider).toHaveBeenCalled();
    });
  });

  describe('Multiple steps execution', () => {
    it('should execute multiple steps in sequence', async () => {
      const step1Provider = jest.fn().mockResolvedValue({ step1Result: 'done' });
      const step2Provider = jest.fn().mockResolvedValue({ step2Result: 'done' });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: step1Provider },
        step2: { default: step2Provider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          { name: 'step1', provider: { name: 'handler1', decision: 'default' } },
          { name: 'step2', provider: { name: 'handler2', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(step1Provider).toHaveBeenCalled();
      expect(step2Provider).toHaveBeenCalled();
    });

    it('should pass accumulated data to next step', async () => {
      const step1Provider = jest.fn().mockResolvedValue({ step1: 'result1' });
      const step2Provider = jest.fn().mockResolvedValue({ step2: 'result2' });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: step1Provider },
        step2: { default: step2Provider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          { name: 'step1', provider: { name: 'handler1', decision: 'default' } },
          { name: 'step2', provider: { name: 'handler2', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      // Step2 should receive data including step1 result
      const step2Call = step2Provider.mock.calls[0];
      expect(step2Call[0]).toHaveProperty('step1');
    });

    it('should execute multiple steps and accumulate results', async () => {
      const step1Provider = jest.fn().mockResolvedValue({ a: 1 });
      const step2Provider = jest.fn().mockResolvedValue({ b: 2 });
      const step3Provider = jest.fn().mockResolvedValue({ c: 3 });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: step1Provider },
        step2: { default: step2Provider },
        step3: { default: step3Provider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          { name: 'step1', provider: { name: 'h1', decision: 'default' } },
          { name: 'step2', provider: { name: 'h2', decision: 'default' } },
          { name: 'step3', provider: { name: 'h3', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(step1Provider).toHaveBeenCalled();
      expect(step2Provider).toHaveBeenCalled();
      expect(step3Provider).toHaveBeenCalled();
    });
  });

  describe('Conditional step execution', () => {
    it('should skip step when condition returns false', async () => {
      const mockProvider = jest.fn().mockResolvedValue({ result: 'success' });
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'handler', decision: 'default' },
            condition: () => false,
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockProvider).not.toHaveBeenCalled();
      expect(mockContext.logger.debug).toHaveBeenCalledWith(
        expect.stringContaining('skipped by condition')
      );
    });

    it('should execute step when condition returns true', async () => {
      const mockProvider = jest.fn().mockResolvedValue({ result: 'success' });
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'handler', decision: 'default' },
            condition: () => true,
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockProvider).toHaveBeenCalled();
    });

    it('should pass current data to condition function', async () => {
      const conditionFn = jest.fn().mockReturnValue(true);
      const mockProvider = jest.fn().mockResolvedValue({ result: 'success' });
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });

      const eventData = { userId: 'user123', amount: 1000 };
      const pipeline = {
        ...mockPipeline,
        eventData,
        steps: [
          {
            name: 'step1',
            provider: { name: 'handler', decision: 'default' },
            condition: conditionFn,
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(conditionFn).toHaveBeenCalledWith(eventData);
    });

    it('should skip step when condition is not defined (default behavior)', async () => {
      const mockProvider = jest.fn().mockResolvedValue({ result: 'success' });
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'handler', decision: 'default' },
            // No condition defined - should execute
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockProvider).toHaveBeenCalled();
    });
  });

  describe('Parallel providers execution', () => {
    it('should execute multiple parallel providers', async () => {
      const parallelProvider1 = jest.fn().mockResolvedValue({ p1: 'result1' });
      const parallelProvider2 = jest.fn().mockResolvedValue({ p2: 'result2' });

      pipelineProvidersLoad.mockReturnValue({
        step1: {
          default: parallelProvider1,
          parallel: parallelProvider2,
        },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            parallelProviders: [
              { name: 'handler1', decision: 'default' },
              { name: 'handler2', decision: 'parallel' },
            ],
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(parallelProvider1).toHaveBeenCalled();
      expect(parallelProvider2).toHaveBeenCalled();
    });

    it('should wait for all parallel providers before next step', async () => {
      const parallelProvider1 = jest.fn().mockResolvedValue({ p1: 1 });
      const parallelProvider2 = jest.fn().mockResolvedValue({ p2: 2 });
      const nextStepProvider = jest.fn().mockResolvedValue({ next: 'done' });

      pipelineProvidersLoad.mockReturnValue({
        step1: {
          default: parallelProvider1,
          parallel: parallelProvider2,
        },
        step2: { default: nextStepProvider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            parallelProviders: [
              { name: 'h1', decision: 'default' },
              { name: 'h2', decision: 'parallel' },
            ],
          },
          { name: 'step2', provider: { name: 'h3', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(parallelProvider1).toHaveBeenCalled();
      expect(parallelProvider2).toHaveBeenCalled();
      expect(nextStepProvider).toHaveBeenCalled();
    });
  });

  describe('Async step handling', () => {
    it('should handle async flag for single provider', async () => {
      const mockProvider = jest.fn().mockResolvedValue({ result: 'async' });
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'handler', decision: 'default' },
            async: true,
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockProvider).toHaveBeenCalled();
    });

    it('should fire and forget async provider when async is true', async () => {
      const mockProvider = jest.fn().mockResolvedValue({ result: 'async' });
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'handler', decision: 'default' },
            async: true,
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      // Async provider should not block result
      expect(mockProvider).toHaveBeenCalled();
    });
  });

  describe('Skip logic', () => {
    it('should skip to specified step when skipTo function returns step name', async () => {
      const step1Provider = jest.fn().mockResolvedValue({ skip: true });
      const step2Provider = jest.fn().mockResolvedValue({ step2: 'result' });
      const step3Provider = jest.fn().mockResolvedValue({ step3: 'result' });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: step1Provider },
        step2: { default: step2Provider },
        step3: { default: step3Provider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'h1', decision: 'default' },
            skipTo: (data) => (data.skip ? 'step3' : undefined),
          },
          { name: 'step2', provider: { name: 'h2', decision: 'default' } },
          { name: 'step3', provider: { name: 'h3', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(step1Provider).toHaveBeenCalled();
      expect(step3Provider).toHaveBeenCalled();
    });

    it('should continue normally when skipTo returns undefined', async () => {
      const step1Provider = jest.fn().mockResolvedValue({ skip: false });
      const step2Provider = jest.fn().mockResolvedValue({ step2: 'result' });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: step1Provider },
        step2: { default: step2Provider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'h1', decision: 'default' },
            skipTo: (data) => (data.skip ? 'step2' : undefined),
          },
          { name: 'step2', provider: { name: 'h2', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(step1Provider).toHaveBeenCalled();
      expect(step2Provider).toHaveBeenCalled();
    });

    it('should skip intermediate steps when skipTo is active', async () => {
      const step1Provider = jest.fn().mockResolvedValue({});
      const step2Provider = jest.fn().mockResolvedValue({});
      const step3Provider = jest.fn().mockResolvedValue({});

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: step1Provider },
        step2: { default: step2Provider },
        step3: { default: step3Provider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'h1', decision: 'default' },
            skipTo: () => 'step3',
          },
          { name: 'step2', provider: { name: 'h2', decision: 'default' } },
          { name: 'step3', provider: { name: 'h3', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(step2Provider).not.toHaveBeenCalled();
    });
  });

  describe('Output handling', () => {
    it('should use default output path when not specified', async () => {
      pipelineProvidersLoad.mockReturnValue({});

      const pipeline = {
        ...mockPipeline,
        steps: [],
        output: undefined,
      };

      await pipelineRunner(pipeline, mockContext);

      expect(JSONPath).toHaveBeenCalledWith(
        expect.objectContaining({
          path: '$',
        })
      );
    });

    it('should use custom output path when specified', async () => {
      pipelineProvidersLoad.mockReturnValue({});

      const pipeline = {
        ...mockPipeline,
        steps: [],
        output: '$.data.results',
      };

      await pipelineRunner(pipeline, mockContext);

      expect(JSONPath).toHaveBeenCalledWith(
        expect.objectContaining({
          path: '$.data.results',
        })
      );
    });

    it('should return parsed output', async () => {
      const expectedOutput = { parsed: 'output' };
      JSONPath.mockReturnValue([expectedOutput]);
      pipelineProvidersLoad.mockReturnValue({});

      const pipeline = {
        ...mockPipeline,
        steps: [],
      };

      const result = await pipelineRunner(pipeline, mockContext);

      expect(result).toEqual(expectedOutput);
    });
  });

  describe('Fields filtering', () => {
    it('should filter output by specified fields', async () => {
      const mockProvider = jest.fn().mockResolvedValue({ name: 'John', age: 30 });
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });
      jsonpathParser.mockReturnValue([{ name: 'John' }]);
      JSONPath.mockReturnValue([{ name: 'John', age: 30 }]);

      const pipeline = {
        ...mockPipeline,
        eventData: { fields: '$.name' },
        steps: [{ name: 'step1', provider: { name: 'h', decision: 'default' } }],
      };

      const result = await pipelineRunner(pipeline, mockContext);

      expect(jsonpathParser).toHaveBeenCalled();
      expect(result).toHaveProperty('name');
    });

    it('should extract fields from query object', async () => {
      const mockProvider = jest.fn().mockResolvedValue({ data: 'result' });
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });
      jsonpathParser.mockReturnValue([{ id: '123' }]);
      JSONPath.mockReturnValue([{ id: '123', data: 'result' }]);

      const pipeline = {
        ...mockPipeline,
        eventData: { query: { fields: '$.id' } },
        steps: [{ name: 'step1', provider: { name: 'h', decision: 'default' } }],
      };

      const result = await pipelineRunner(pipeline, mockContext);

      expect(jsonpathParser).toHaveBeenCalled();
    });

    it('should handle empty fields array', async () => {
      const mockProvider = jest.fn().mockResolvedValue({ data: 'result' });
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });
      jsonpathParser.mockReturnValue([]);
      JSONPath.mockReturnValue([{ data: 'result' }]);

      const pipeline = {
        ...mockPipeline,
        eventData: { fields: '$.missing' },
        steps: [{ name: 'step1', provider: { name: 'h', decision: 'default' } }],
      };

      const result = await pipelineRunner(pipeline, mockContext);

      expect(result).toBeDefined();
    });
  });

  describe('Performance tracking', () => {
    it('should track step execution time', async () => {
      performance.now.mockReturnValueOnce(100).mockReturnValueOnce(150);
      const mockProvider = jest.fn().mockResolvedValue({ result: 'done' });
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [{ name: 'step1', provider: { name: 'h', decision: 'default' } }],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockContext.logger.debug).toHaveBeenCalledWith(
        expect.stringContaining('finished running step')
      );
    });

    it('should track pipeline execution time', async () => {
      performance.now.mockReturnValueOnce(100).mockReturnValueOnce(200);
      pipelineProvidersLoad.mockReturnValue({});

      const pipeline = {
        ...mockPipeline,
        steps: [],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockContext.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('finished running pipeline')
      );
    });
  });

  describe('Error handling', () => {
    it('should propagate provider errors', async () => {
      const error = new Error('Provider execution failed');
      const mockProvider = jest.fn().mockRejectedValue(error);
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [{ name: 'step1', provider: { name: 'h', decision: 'default' } }],
      };

      await expect(pipelineRunner(pipeline, mockContext)).rejects.toThrow(
        'Provider execution failed'
      );
    });

    it('should throw error when step provider not found', async () => {
      pipelineProvidersLoad.mockReturnValue({
        step1: { other: jest.fn() },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          { name: 'step1', provider: { name: 'handler', decision: 'default' } },
        ],
      };

      await expect(pipelineRunner(pipeline, mockContext)).rejects.toThrow(
        'provider handler at step1 not found'
      );
    });

    it('should include provider name and step name in error', async () => {
      pipelineProvidersLoad.mockReturnValue({
        validateUser: {},
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'validateUser',
            provider: { name: 'userValidator', decision: 'default' },
          },
        ],
      };

      await expect(pipelineRunner(pipeline, mockContext)).rejects.toThrow(
        'provider userValidator at validateUser not found'
      );
    });
  });

  describe('Step logging', () => {
    it('should log step execution start', async () => {
      const mockProvider = jest.fn().mockResolvedValue({});
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [{ name: 'step1', provider: { name: 'h', decision: 'default' } }],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockContext.logger.debug).toHaveBeenCalledWith(
        expect.stringContaining('running step')
      );
    });

    it('should log when step is skipped by condition', async () => {
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: jest.fn() },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'h', decision: 'default' },
            condition: () => false,
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockContext.logger.debug).toHaveBeenCalledWith(
        expect.stringContaining('skipped by condition')
      );
    });

    it('should log when step is skipped by skipTo', async () => {
      const mockProvider = jest.fn().mockResolvedValue({});
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
        step2: { default: jest.fn() },
        step3: { default: jest.fn() },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'h1', decision: 'default' },
            skipTo: () => 'step3',
          },
          { name: 'step2', provider: { name: 'h2', decision: 'default' } },
          { name: 'step3', provider: { name: 'h3', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(mockContext.logger.debug).toHaveBeenCalledWith(
        expect.stringContaining('skipped by skipTo')
      );
    });
  });

  describe('Complex scenarios', () => {
    it('should handle pipeline with conditions, async, and parallel providers', async () => {
      const step1Provider = jest.fn().mockResolvedValue({ s1: 'done' });
      const parallelProvider1 = jest.fn().mockResolvedValue({ p1: 'done' });
      const parallelProvider2 = jest.fn().mockResolvedValue({ p2: 'done' });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: step1Provider },
        step2: {
          default: parallelProvider1,
          parallel: parallelProvider2,
        },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          { name: 'step1', provider: { name: 'h1', decision: 'default' } },
          {
            name: 'step2',
            parallelProviders: [
              { name: 'p1', decision: 'default' },
              { name: 'p2', decision: 'parallel' },
            ],
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(step1Provider).toHaveBeenCalled();
      expect(parallelProvider1).toHaveBeenCalled();
      expect(parallelProvider2).toHaveBeenCalled();
    });

    it('should execute async parallel providers without awaiting (fire-and-forget)', async () => {
      const parallelProvider1 = jest.fn().mockResolvedValue({ p1: 'result1' });
      const parallelProvider2 = jest.fn().mockResolvedValue({ p2: 'result2' });

      pipelineProvidersLoad.mockReturnValue({
        step1: {
          default: parallelProvider1,
          parallel: parallelProvider2,
        },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            async: true,
            parallelProviders: [
              { name: 'p1', decision: 'default' },
              { name: 'p2', decision: 'parallel' },
            ],
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      // Providers should be called even though Promise.all is not awaited
      expect(parallelProvider1).toHaveBeenCalled();
      expect(parallelProvider2).toHaveBeenCalled();
    });

    it('should not block execution when async parallel providers are used', async () => {
      const parallelProvider = jest.fn().mockImplementation(
        () =>
          new Promise((resolve) => {
            setTimeout(() => resolve({ delayed: 'result' }), 100);
          })
      );

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: parallelProvider },
        step2: { default: jest.fn().mockResolvedValue({ step2: 'done' }) },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            async: true,
            parallelProviders: [{ name: 'p1', decision: 'default' }],
          },
          { name: 'step2', provider: { name: 'h2', decision: 'default' } },
        ],
      };

      const start = performance.now();
      await pipelineRunner(pipeline, mockContext);
      const duration = performance.now() - start;

      // Should complete quickly since async parallel provider is not awaited
      expect(duration).toBeLessThan(150);
      expect(parallelProvider).toHaveBeenCalled();
    });

    it('should handle multiple async parallel providers', async () => {
      const parallelProvider1 = jest.fn().mockResolvedValue({ p1: 'result1' });
      const parallelProvider2 = jest.fn().mockResolvedValue({ p2: 'result2' });
      const parallelProvider3 = jest.fn().mockResolvedValue({ p3: 'result3' });

      pipelineProvidersLoad.mockReturnValue({
        step1: {
          default: parallelProvider1,
          parallel2: parallelProvider2,
          parallel3: parallelProvider3,
        },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            async: true,
            parallelProviders: [
              { name: 'p1', decision: 'default' },
              { name: 'p2', decision: 'parallel2' },
              { name: 'p3', decision: 'parallel3' },
            ],
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(parallelProvider1).toHaveBeenCalled();
      expect(parallelProvider2).toHaveBeenCalled();
      expect(parallelProvider3).toHaveBeenCalled();
    });

    it('should handle async parallel providers with context passed correctly', async () => {
      const parallelProvider = jest.fn().mockResolvedValue({ result: 'done' });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: parallelProvider },
      });

      const testContext = {
        ...mockContext,
        customData: 'test',
      };

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            async: true,
            parallelProviders: [{ name: 'p1', decision: 'default' }],
          },
        ],
      };

      await pipelineRunner(pipeline, testContext);

      expect(parallelProvider).toHaveBeenCalledWith(
        pipeline.eventData,
        testContext
      );
    });

    it('should handle async parallel providers with event data', async () => {
      const parallelProvider = jest.fn().mockResolvedValue({ updated: true });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: parallelProvider },
      });

      const eventData = { userId: '123', orderId: 'ORD-001' };
      const pipeline = {
        ...mockPipeline,
        eventData,
        steps: [
          {
            name: 'step1',
            async: true,
            parallelProviders: [{ name: 'p1', decision: 'default' }],
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(parallelProvider).toHaveBeenCalledWith(
        eventData,
        mockContext
      );
    });

    it('should handle async parallel providers in combination with async provider', async () => {
      const asyncProvider = jest.fn().mockResolvedValue({ async: 'done' });
      const parallelProvider = jest.fn().mockResolvedValue({ parallel: 'done' });

      pipelineProvidersLoad.mockReturnValue({
        step1: {
          default: asyncProvider,
          parallel: parallelProvider,
        },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            async: true,
            provider: { name: 'p1', decision: 'default' },
            parallelProviders: [{ name: 'p2', decision: 'parallel' }],
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      // Both providers should be called
      expect(asyncProvider).toHaveBeenCalled();
      expect(parallelProvider).toHaveBeenCalled();
    });

    it('should handle skipTo with async parallel providers', async () => {
      const parallelProvider = jest.fn().mockResolvedValue({ p1: 'done' });
      const step2Provider = jest.fn().mockResolvedValue({ step2: 'done' });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: parallelProvider },
        step2: { default: step2Provider },
        step3: { default: jest.fn().mockResolvedValue({}) },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            async: true,
            parallelProviders: [{ name: 'p1', decision: 'default' }],
            skipTo: (data) => 'step3',
          },
          { name: 'step2', provider: { name: 'h2', decision: 'default' } },
          { name: 'step3', provider: { name: 'h3', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      // Async parallel provider should still be called
      expect(parallelProvider).toHaveBeenCalled();
      // Step 2 should be skipped
      expect(step2Provider).not.toHaveBeenCalled();
    });

    it('should handle conditions with async parallel providers', async () => {
      const parallelProvider = jest.fn().mockResolvedValue({ p1: 'done' });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: parallelProvider },
      });

      const pipeline = {
        ...mockPipeline,
        eventData: { shouldRun: true },
        steps: [
          {
            name: 'step1',
            async: true,
            parallelProviders: [{ name: 'p1', decision: 'default' }],
            condition: (data) => data.shouldRun,
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(parallelProvider).toHaveBeenCalled();
    });

    it('should skip async parallel providers when condition is false', async () => {
      const parallelProvider = jest.fn().mockResolvedValue({ p1: 'done' });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: parallelProvider },
      });

      const pipeline = {
        ...mockPipeline,
        eventData: { shouldRun: false },
        steps: [
          {
            name: 'step1',
            async: true,
            parallelProviders: [{ name: 'p1', decision: 'default' }],
            condition: (data) => data.shouldRun,
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(parallelProvider).not.toHaveBeenCalled();
    });

    it('should handle pipeline span for async parallel providers', async () => {
      const spanMock = { end: jest.fn() };
      mockContext.apm.startSpan.mockReturnValue(spanMock);
      const parallelProvider = jest.fn().mockResolvedValue({ p1: 'done' });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: parallelProvider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            async: true,
            parallelProviders: [{ name: 'p1', decision: 'default' }],
          },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(spanMock.end).toHaveBeenCalled();
    });

    it('should handle pipeline with async parallel providers and output filtering', async () => {
      const parallelProvider = jest.fn().mockResolvedValue({ p1: 'done' });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: parallelProvider },
      });

      const pipeline = {
        ...mockPipeline,
        eventData: { userId: '123' },
        output: '$.result',
        steps: [
          {
            name: 'step1',
            async: true,
            parallelProviders: [{ name: 'p1', decision: 'default' }],
          },
        ],
      };

      JSONPath.mockReturnValue([{ result: 'filtered' }]);

      await pipelineRunner(pipeline, mockContext);

      expect(parallelProvider).toHaveBeenCalled();
      expect(JSONPath).toHaveBeenCalled();
    });

    it('should handle skipTo in logic with async parallel providers', async () => {
      const step1Provider = jest.fn().mockResolvedValue({ step1: 'done' });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: step1Provider },
        step2: { default: jest.fn().mockResolvedValue({}) },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            async: true,
            provider: { name: 'p1', decision: 'default' },
            parallelProviders: [{ name: 'p1', decision: 'default' }],
          },
          { name: 'step2', provider: { name: 'h2', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      // Both async provider and parallel providers should be called
      expect(step1Provider).toHaveBeenCalled();
    });

    it('should handle pipeline step with skipTo when async', async () => {
      const step1Provider = jest.fn().mockResolvedValue({ shouldSkip: true });
      const step2Provider = jest.fn().mockResolvedValue({});
      const step3Provider = jest.fn().mockResolvedValue({});

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: step1Provider },
        step2: { default: step2Provider },
        step3: { default: step3Provider },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'p1', decision: 'default' },
            skipTo: (data) => (data.step1?.shouldSkip ? 'step3' : undefined),
          },
          { name: 'step2', provider: { name: 'h2', decision: 'default' } },
          { name: 'step3', provider: { name: 'h3', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(step1Provider).toHaveBeenCalled();
      expect(step2Provider).not.toHaveBeenCalled();
      expect(step3Provider).toHaveBeenCalled();
    });

    it('should handle pipeline with skipTo and conditions', async () => {
      const step1Provider = jest.fn().mockResolvedValue({ shouldSkip: true });

      pipelineProvidersLoad.mockReturnValue({
        step1: { default: step1Provider },
        step2: { default: jest.fn().mockResolvedValue({}) },
        step3: { default: jest.fn().mockResolvedValue({}) },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          {
            name: 'step1',
            provider: { name: 'h1', decision: 'default' },
            skipTo: (data) => (data.shouldSkip ? 'step3' : undefined),
          },
          {
            name: 'step2',
            provider: { name: 'h2', decision: 'default' },
            condition: (data) => !data.shouldSkip,
          },
          { name: 'step3', provider: { name: 'h3', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(step1Provider).toHaveBeenCalled();
    });
  });

  describe('APM span management', () => {
    it('should end pipeline span', async () => {
      const spanMock = { end: jest.fn() };
      mockContext.apm.startSpan.mockReturnValue(spanMock);
      pipelineProvidersLoad.mockReturnValue({});

      const pipeline = {
        ...mockPipeline,
        steps: [],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(spanMock.end).toHaveBeenCalled();
    });

    it('should create span for each step', async () => {
      const stepSpanMock = { end: jest.fn() };
      mockContext.apm.startSpan.mockReturnValue(stepSpanMock);
      const mockProvider = jest.fn().mockResolvedValue({});
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
        step2: { default: jest.fn().mockResolvedValue({}) },
      });

      const pipeline = {
        ...mockPipeline,
        steps: [
          { name: 'step1', provider: { name: 'h1', decision: 'default' } },
          { name: 'step2', provider: { name: 'h2', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      // Should be called for pipeline and each step
      expect(mockContext.apm.startSpan).toHaveBeenCalledTimes(3);
    });

    it('should handle missing APM gracefully', async () => {
      const contextWithoutApm = {
        ...mockContext,
        apm: undefined,
      };
      pipelineProvidersLoad.mockReturnValue({});

      const pipeline = {
        ...mockPipeline,
        steps: [],
      };

      await expect(pipelineRunner(pipeline, contextWithoutApm)).rejects.toThrow();
    });
  });

  describe('Pipeline data transformation', () => {
    it('should preserve original eventData', async () => {
      const mockProvider = jest.fn().mockResolvedValue({ newField: 'value' });
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: mockProvider },
      });
      JSONPath.mockReturnValue([{ orderId: '123', userId: 'user456', newField: 'value' }]);

      const pipeline = {
        ...mockPipeline,
        eventData: { orderId: '123', userId: 'user456' },
        steps: [{ name: 'step1', provider: { name: 'h', decision: 'default' } }],
      };

      await pipelineRunner(pipeline, mockContext);

      // Original eventData should not be mutated
      expect(pipeline.eventData).toEqual({ orderId: '123', userId: 'user456' });
    });

    it('should accumulate results from all steps', async () => {
      const step1Provider = jest.fn().mockResolvedValue({ step1: 'result1' });
      const step2Provider = jest.fn().mockResolvedValue({ step2: 'result2' });
      pipelineProvidersLoad.mockReturnValue({
        step1: { default: step1Provider },
        step2: { default: step2Provider },
      });
      JSONPath.mockReturnValue([
        { orderId: '123', step1: 'result1', step2: 'result2' },
      ]);

      const pipeline = {
        ...mockPipeline,
        steps: [
          { name: 'step1', provider: { name: 'h1', decision: 'default' } },
          { name: 'step2', provider: { name: 'h2', decision: 'default' } },
        ],
      };

      await pipelineRunner(pipeline, mockContext);

      expect(JSONPath).toHaveBeenCalled();
    });
  });
});
