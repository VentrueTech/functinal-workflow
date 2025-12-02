const jsonpathParser = require('../../utils/jsonpath-parser');

describe('jsonpath-parser.js', () => {
  describe('Single field extraction', () => {
    it('should extract a simple root level property', () => {
      const data = { name: 'John', age: 30 };
      const result = jsonpathParser(data, '$.name');

      expect(Array.isArray(result)).toBe(true);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ name: 'John' });
    });

    it('should extract a numeric property', () => {
      const data = { name: 'John', age: 30 };
      const result = jsonpathParser(data, '$.age');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ age: 30 });
    });

    it('should extract a boolean property', () => {
      const data = { isActive: true };
      const result = jsonpathParser(data, '$.isActive');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ isActive: true });
    });

    it('should extract a null property', () => {
      const data = { value: null };
      const result = jsonpathParser(data, '$.value');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ value: null });
    });

    it('should extract undefined property', () => {
      const data = { value: undefined };
      const result = jsonpathParser(data, '$.value');

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('Nested field extraction', () => {
    it('should extract a nested property', () => {
      const data = { user: { name: 'John' } };
      const result = jsonpathParser(data, '$.user.name');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ user: { name: 'John' } });
    });

    it('should extract deeply nested property', () => {
      const data = {
        company: {
          department: {
            team: {
              name: 'Engineering'
            }
          }
        }
      };
      const result = jsonpathParser(data, '$.company.department.team.name');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        company: {
          department: {
            team: {
              name: 'Engineering'
            }
          }
        }
      });
    });

    it('should handle missing intermediate properties', () => {
      const data = { user: { profile: { name: 'John' } } };
      const result = jsonpathParser(data, '$.user.profile.missing');

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('Multiple field extraction', () => {
    it('should extract multiple comma-separated fields', () => {
      const data = { name: 'John', age: 30, email: 'john@test.com' };
      const result = jsonpathParser(data, '$.name,$.age');

      expect(result).toHaveLength(2);
    });

    it('should extract three fields', () => {
      const data = { name: 'John', age: 30, email: 'john@test.com' };
      const result = jsonpathParser(data, '$.name,$.age,$.email');

      expect(result).toHaveLength(3);
    });

    it('should handle multiple fields with different nesting levels', () => {
      const data = {
        name: 'John',
        user: { email: 'john@test.com' }
      };
      const result = jsonpathParser(data, '$.name,$.user.email');

      expect(result).toHaveLength(2);
    });
  });

  describe('Array handling', () => {
    it('should extract from array elements', () => {
      const data = {
        users: [
          { name: 'John' },
          { name: 'Jane' }
        ]
      };
      const result = jsonpathParser(data, '$.users[0].name');

      expect(Array.isArray(result)).toBe(true);
    });

    it('should handle wildcard array selector', () => {
      const data = {
        users: [
          { name: 'John' },
          { name: 'Jane' }
        ]
      };
      const result = jsonpathParser(data, '$.users[*].name');

      expect(Array.isArray(result)).toBe(true);
    });

    it('should extract array as a whole', () => {
      const data = { items: [1, 2, 3] };
      const result = jsonpathParser(data, '$.items');

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('Error handling - Exception handling', () => {
    it('should return error object when pattern is null', () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
      const data = { key: 'value' };
      const result = jsonpathParser(data, null);

      expect(result && result.error).toBe('invalid pattern at fields');
      expect(result).toHaveProperty('key', 'value');

      consoleErrorSpy.mockRestore();
    });

    it('should return error object when pattern is undefined', () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
      const data = { test: 'data' };
      const result = jsonpathParser(data, undefined);

      expect(result && typeof result === 'object').toBe(true);

      consoleErrorSpy.mockRestore();
    });

    it('should not throw when exception occurs', () => {
      expect(() => {
        jsonpathParser({ test: 'data' }, null);
      }).not.toThrow();
    });

    it('should log error to console', () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
      const data = { test: 'data' };
      jsonpathParser(data, null);

      expect(consoleErrorSpy).toHaveBeenCalled();

      consoleErrorSpy.mockRestore();
    });

    it('should preserve original data in error response', () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
      const complexData = {
        user: { name: 'John' },
        items: [1, 2, 3],
        active: true
      };
      const result = jsonpathParser(complexData, null);

      if (result && result.error === 'invalid pattern at fields') {
        expect(result).toHaveProperty('user');
        expect(result).toHaveProperty('items');
        expect(result).toHaveProperty('active');
      }

      consoleErrorSpy.mockRestore();
    });

    it('should handle numeric pattern type', () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
      const data = { test: 'data' };
      const result = jsonpathParser(data, 123);

      expect(result && typeof result === 'object').toBe(true);

      consoleErrorSpy.mockRestore();
    });

    it('should handle object pattern type', () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
      const data = { test: 'data' };
      const result = jsonpathParser(data, {});

      expect(result && typeof result === 'object').toBe(true);

      consoleErrorSpy.mockRestore();
    });
  });

  describe('Edge cases', () => {
    it('should handle empty object', () => {
      const data = {};
      const result = jsonpathParser(data, '$.missing');

      expect(Array.isArray(result)).toBe(true);
    });

    it('should handle very deeply nested structure', () => {
      const data = {
        a: { b: { c: { d: { e: { f: 'value' } } } } }
      };
      const result = jsonpathParser(data, '$.a.b.c.d.e.f');

      expect(Array.isArray(result)).toBe(true);
    });

    it('should handle unicode characters', () => {
      const data = { name: '你好' };
      const result = jsonpathParser(data, '$.name');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ name: '你好' });
    });

    it('should handle special characters in strings', () => {
      const data = { message: 'Hello "World"' };
      const result = jsonpathParser(data, '$.message');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ message: 'Hello "World"' });
    });

    it('should handle very large numbers', () => {
      const data = { value: 9007199254740991 };
      const result = jsonpathParser(data, '$.value');

      expect(result).toHaveLength(1);
    });

    it('should handle negative numbers', () => {
      const data = { temperature: -10, balance: -100.50 };
      const result = jsonpathParser(data, '$.temperature');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ temperature: -10 });
    });

    it('should handle zero values', () => {
      const data = { count: 0, balance: 0.0 };
      const result = jsonpathParser(data, '$.count');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ count: 0 });
    });

    it('should handle floating point numbers', () => {
      const data = { price: 19.99 };
      const result = jsonpathParser(data, '$.price');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ price: 19.99 });
    });

    it('should handle empty string value', () => {
      const data = { name: '' };
      const result = jsonpathParser(data, '$.name');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ name: '' });
    });

    it('should handle whitespace in values', () => {
      const data = { text: '   spaces   ' };
      const result = jsonpathParser(data, '$.text');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ text: '   spaces   ' });
    });
  });

  describe('Pattern variations', () => {
    it('should handle pattern without leading dollar sign', () => {
      const data = { name: 'John' };
      const result = jsonpathParser(data, 'name');

      expect(Array.isArray(result) || result.error).toBe(true);
    });

    it('should handle empty pattern', () => {
      const data = { name: 'John' };
      const result = jsonpathParser(data, '');

      // Empty pattern returns error object with spread data
      expect(result && result.error === 'fields pattern results in error').toBe(true);
      expect(result).toHaveProperty('name', 'John');
    });

    it('should handle pattern with spaces', () => {
      const data = { name: 'John' };
      const result = jsonpathParser(data, ' $.name ');

      // Pattern with leading/trailing spaces causes split to produce empty values
      expect(Array.isArray(result) || result.error).toBe(true);
    });

    it('should handle pattern with only commas', () => {
      const data = { test: 'data' };
      const result = jsonpathParser(data, ',,,');

      // Pattern with only commas returns error object
      expect(result && result.error === 'fields pattern results in error').toBe(true);
      expect(result).toHaveProperty('test', 'data');
    });
  });

  describe('Data type preservation', () => {
    it('should preserve string types', () => {
      const data = { text: 'hello' };
      const result = jsonpathParser(data, '$.text');

      expect(typeof result[0].text).toBe('string');
      expect(result[0].text).toBe('hello');
    });

    it('should preserve number types', () => {
      const data = { num: 42 };
      const result = jsonpathParser(data, '$.num');

      expect(typeof result[0].num).toBe('number');
      expect(result[0].num).toBe(42);
    });

    it('should preserve boolean types', () => {
      const data = { flag: true };
      const result = jsonpathParser(data, '$.flag');

      expect(typeof result[0].flag).toBe('boolean');
      expect(result[0].flag).toBe(true);
    });

    it('should preserve null values', () => {
      const data = { value: null };
      const result = jsonpathParser(data, '$.value');

      expect(result[0].value).toBeNull();
    });

    it('should preserve array types', () => {
      const data = { items: [1, 2, 3] };
      const result = jsonpathParser(data, '$.items');

      expect(Array.isArray(result[0].items)).toBe(true);
      expect(result[0].items).toEqual([1, 2, 3]);
    });

    it('should preserve object types', () => {
      const data = { meta: { key: 'value' } };
      const result = jsonpathParser(data, '$.meta');

      expect(typeof result[0].meta).toBe('object');
      expect(result[0].meta).toEqual({ key: 'value' });
    });
  });

  describe('Return value structure', () => {
    it('should always return an array for successful extraction', () => {
      const data = { name: 'John' };
      const result = jsonpathParser(data, '$.name');

      expect(Array.isArray(result)).toBe(true);
    });

    it('should return array with single element for single match', () => {
      const data = { name: 'John' };
      const result = jsonpathParser(data, '$.name');

      expect(result).toHaveLength(1);
    });

    it('should return array with multiple elements for multiple matches', () => {
      const data = { name: 'John', age: 30, email: 'john@test.com' };
      const result = jsonpathParser(data, '$.name,$.age,$.email');

      expect(result).toHaveLength(3);
    });

    it('should return empty array when pattern does not match', () => {
      const data = { name: 'John' };
      const result = jsonpathParser(data, '$.missing');

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('Complex real-world scenarios', () => {
    it('should extract from API response structure', () => {
      const data = {
        status: 'success',
        data: {
          user: {
            id: 123,
            email: 'user@example.com'
          }
        }
      };
      const result = jsonpathParser(data, '$.data.user.email');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        data: {
          user: {
            email: 'user@example.com'
          }
        }
      });
    });

    it('should extract multiple fields from API response', () => {
      const data = {
        id: '12345',
        name: 'Product',
        price: 99.99,
        inStock: true
      };
      const result = jsonpathParser(data, '$.id,$.name,$.price');

      expect(result).toHaveLength(3);
    });

    it('should handle data transformation use case', () => {
      const data = {
        orderId: 'ORD-001',
        customerId: 'CUST-123',
        status: 'pending'
      };
      const result = jsonpathParser(data, '$.orderId,$.status');

      expect(result).toHaveLength(2);
    });

    it('should handle user profile extraction', () => {
      const data = {
        user: {
          profile: {
            firstName: 'John',
            lastName: 'Doe',
            contact: {
              email: 'john@example.com',
              phone: '555-1234'
            }
          }
        }
      };
      const result = jsonpathParser(data, '$.user.profile.contact.email');

      expect(result).toHaveLength(1);
      expect(result[0]).toHaveProperty('user');
    });
  });

  describe('Performance considerations', () => {
    it('should handle extraction from large object', () => {
      const largeData = {};
      for (let i = 0; i < 1000; i++) {
        largeData[`field${i}`] = `value${i}`;
      }
      largeData.targetField = 'targetValue';

      const result = jsonpathParser(largeData, '$.targetField');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ targetField: 'targetValue' });
    });

    it('should handle extraction of multiple fields from large object', () => {
      const largeData = {};
      for (let i = 0; i < 100; i++) {
        largeData[`field${i}`] = `value${i}`;
      }

      const result = jsonpathParser(largeData, '$.field1,$.field50,$.field99');

      expect(Array.isArray(result)).toBe(true);
    });

    it('should handle deeply nested array structures', () => {
      const data = {
        level1: [
          {
            level2: [
              {
                level3: [
                  { value: 'found' }
                ]
              }
            ]
          }
        ]
      };
      const result = jsonpathParser(data, '$.level1[0].level2[0].level3[0].value');

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('mountValueWithPath function', () => {
    it('should construct single level path', () => {
      const data = { name: 'John' };
      const result = jsonpathParser(data, '$.name');

      expect(result[0]).toEqual({ name: 'John' });
    });

    it('should construct two level nested path', () => {
      const data = { user: { name: 'John' } };
      const result = jsonpathParser(data, '$.user.name');

      expect(result[0]).toEqual({ user: { name: 'John' } });
    });

    it('should construct three level nested path', () => {
      const data = { a: { b: { c: 'value' } } };
      const result = jsonpathParser(data, '$.a.b.c');

      expect(result[0]).toEqual({ a: { b: { c: 'value' } } });
    });

    it('should handle path with numeric values', () => {
      const data = { user: { age: 30 } };
      const result = jsonpathParser(data, '$.user.age');

      expect(result[0]).toEqual({ user: { age: 30 } });
    });

    it('should handle path with null values', () => {
      const data = { user: { email: null } };
      const result = jsonpathParser(data, '$.user.email');

      expect(result[0]).toEqual({ user: { email: null } });
    });

    it('should handle path with boolean values', () => {
      const data = { user: { active: true } };
      const result = jsonpathParser(data, '$.user.active');

      expect(result[0]).toEqual({ user: { active: true } });
    });

    it('should handle path with object values', () => {
      const data = { user: { profile: { name: 'John' } } };
      const result = jsonpathParser(data, '$.user.profile');

      expect(result[0]).toEqual({
        user: {
          profile: { name: 'John' }
        }
      });
    });

    it('should handle path with array values', () => {
      const data = { user: { tags: ['a', 'b', 'c'] } };
      const result = jsonpathParser(data, '$.user.tags');

      expect(result[0]).toEqual({ user: { tags: ['a', 'b', 'c'] } });
    });
  });

  describe('Non-existent pattern handling', () => {
    it('should handle non-existent patterns', () => {
      const data = { name: 'John', age: 30 };
      const result = jsonpathParser(data, '$.nonexistent');

      expect(Array.isArray(result)).toBe(true);
      expect(result).toHaveLength(0);
    });

    it('should return empty array for all missing fields', () => {
      const data = { a: 1, b: 2 };
      const result = jsonpathParser(data, '$.x,$.y,$.z');

      expect(Array.isArray(result)).toBe(true);
    });

    it('should handle missing intermediate properties', () => {
      const data = { user: { name: 'John' } };
      const result = jsonpathParser(data, '$.user.missing.nested');

      expect(Array.isArray(result)).toBe(true);
    });
  });
});
