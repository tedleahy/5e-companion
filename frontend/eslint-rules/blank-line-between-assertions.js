/** @type {import('eslint').Rule.RuleModule} */

/**
 * Asks for a blank line between neighboring `expect` statements, as AGENTS.md does. Reviews kept
 * spending a round on it.
 */
module.exports = {
    meta: {
        type: 'layout',
        docs: { description: 'Require a blank line between adjacent assertions.' },
        fixable: 'whitespace',
        schema: [],
        messages: { blankLine: 'Put a blank line between adjacent assertions.' },
    },
    create(context) {
        const { sourceCode } = context;

        function check(node) {
            node.body.forEach((statement, index) => {
                const previous = node.body[index - 1];
                if (!previous || !isAssertion(previous) || !isAssertion(statement)) return;
                const last = sourceCode.getLastToken(previous);
                // A comment above the second assertion belongs to it, so the gap is measured to that.
                // One at the end of the first assertion's own line doesn't.
                const next = sourceCode
                    .getTokensBetween(previous, statement, { includeComments: true })
                    .concat(sourceCode.getFirstToken(statement))
                    .find((token) => token.loc.start.line > last.loc.end.line);
                if (next && next.loc.start.line - last.loc.end.line > 1) return;
                context.report({
                    node: statement,
                    messageId: 'blankLine',
                    fix: (fixer) =>
                        next
                            ? fixer.insertTextBeforeRange(
                                  [next.range[0] - next.loc.start.column, next.range[1]],
                                  '\n',
                              )
                            : fixer.insertTextBefore(statement, '\n\n'),
                });
            });
        }

        return { Program: check, BlockStatement: check };
    },
};

/** Whether a statement is `expect(...)` with its matchers, awaited or not. */
function isAssertion(statement) {
    if (statement.type !== 'ExpressionStatement') return false;
    let node = statement.expression;
    if (node.type === 'AwaitExpression') node = node.argument;
    while (node.type === 'CallExpression' || node.type === 'MemberExpression') {
        node = node.type === 'CallExpression' ? node.callee : node.object;
    }
    return node.type === 'Identifier' && node.name === 'expect';
}
