const { RuleTester } = require('eslint');
const rule = require('./blank-line-between-assertions');

const errors = [{ messageId: 'blankLine' }];

new RuleTester().run('blank-line-between-assertions', rule, {
    valid: [
        'expect(a).toBe(1);\n\nexpect(b).not.toBe(2);',
        'expect(a).toBe(1);\n\n// Why b matters.\nexpect(b).toBe(2);',
        'expect(a).toBe(1);\nconst b = 2;\nexpect(b).toBe(2);',
    ],
    invalid: [
        {
            code: 'it("x", async () => {\n    await expect(a).resolves.toBe(1);\n    expect(b).not.toBe(2);\n});',
            output: 'it("x", async () => {\n    await expect(a).resolves.toBe(1);\n\n    expect(b).not.toBe(2);\n});',
            errors,
        },
        {
            code: 'expect(a).toBe(1); // One.\n// Why b matters.\nexpect(b).toBe(2);',
            output: 'expect(a).toBe(1); // One.\n\n// Why b matters.\nexpect(b).toBe(2);',
            errors,
        },
        {
            code: 'expect(a).toBe(1); expect(b).toBe(2);',
            output: 'expect(a).toBe(1); \n\nexpect(b).toBe(2);',
            errors,
        },
    ],
});
