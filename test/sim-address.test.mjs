import test from 'node:test';
import assert from 'node:assert/strict';
import { simConnectAddress, staticIpv4Port } from '../src/sim-address.mjs';

test('static IPv4 port from SimConnect.xml', () => {
    const xml = `<SimBase.Document><SimConnect.Comm><Protocol>Pipe</Protocol><Port>Custom/SimConnect</Port></SimConnect.Comm>
      <SimConnect.Comm><Protocol>IPv4</Protocol><Address>127.0.0.1</Address><Port>50500</Port></SimConnect.Comm></SimBase.Document>`;
    assert.equal(staticIpv4Port(xml), 50500);
    assert.equal(staticIpv4Port('<SimConnect.Comm><Protocol>IPv4</Protocol><Port>0</Port></SimConnect.Comm>'), null);
});

test('explicit address and environment', () => {
    const ctx = { platform: 'linux', env: {}, home: '/nonexistent' };
    assert.deepEqual(simConnectAddress('10.0.0.5:500', ctx), { host: '10.0.0.5', port: 500 });
    assert.deepEqual(simConnectAddress(undefined, { ...ctx, env: { MSFS_SIMCONNECT: '192.168.1.2:50500' } }), { host: '192.168.1.2', port: 50500 });
    assert.equal(simConnectAddress(undefined, { platform: 'win32', env: {}, home: 'C:\\Users\\x' }), null);
    assert.deepEqual(simConnectAddress(undefined, ctx), { host: '127.0.0.1', port: 500 });
});
