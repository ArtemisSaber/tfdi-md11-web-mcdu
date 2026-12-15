import test from 'node:test';
import assert from 'node:assert/strict';
import { HOSTED_PAGE, parseArgs } from '../src/cli.mjs';

test('options', () => {
    assert.deepEqual(parseArgs([]).opt, { port: 8311, listen: '0.0.0.0', name: 'md11-mcdu', sim: undefined, allowHosts: [], allowOrigins: [] });
    const { opt } = parseArgs(['--port', '9000', '--listen', '127.0.0.1', '--sim', '127.0.0.1:500', '--allow-host', 'sim.lan',
        '--allow-origin', 'https://me.example/mcdu/']);
    assert.deepEqual(opt, { port: 9000, listen: '127.0.0.1', name: 'md11-mcdu', sim: '127.0.0.1:500', allowHosts: ['sim.lan'], allowOrigins: ['https://me.example/mcdu/'] });
    assert.equal(parseArgs(['--name', 'Left-MCDU']).opt.name, 'left-mcdu');
    assert.equal(parseArgs(['--no-name', '--port', '9000']).opt.name, null);
    assert.match(parseArgs(['--name', 'no spaces']).error, /--name/);
    assert.equal(parseArgs(['--help']).help, true);
    assert.match(parseArgs(['--port', '0']).error, /port/);
    assert.match(parseArgs(['--allow-origin', 'nope']).error, /not a URL/);
    assert.match(parseArgs(['--port']).error, /needs a value/);
    assert.match(parseArgs(['--bogus', 'x']).error, /unknown option/);
});

test('the hosted page is an https URL', () => {
    assert.match(HOSTED_PAGE, /^https:\/\/[^/]+\//);
});
