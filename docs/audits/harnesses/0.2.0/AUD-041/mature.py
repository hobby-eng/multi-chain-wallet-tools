"""Mine only ephemeral local fixture blocks. No peer, wallet, import or broadcast."""
import base64, http.client, json, os, socket, subprocess, sys, tempfile, time
from collections import Counter
from pathlib import Path
from hashlib import sha256
from decimal import Decimal

coin=sys.argv[1]
root=Path(__file__).resolve().parent
base=Path('../workingspace/wallet-aud039-core').resolve()
daemon=base / dict(bitcoin='bitcoin-32.1/bin/bitcoind', litecoin='litecoin-0.21.5.8/bin/litecoind',
                   dash='dashcore-24.0.7/bin/dashd')[coin]
expected=dict(bitcoin='580ac61190154da31aac3f82d13c4254ef453d70e1bf2c39d338dac5129c92ac',
              litecoin='63fb440cdc5e2e7d46144b8e3a47dab4725fa9c056a77b8b12b11854504f4838',
              dash='bb066ae4a07eb3681f766bfe2f29443527b58ddb49b82cb3875f6c0db6776d5e')
assert sha256(daemon.read_bytes()).hexdigest()==expected[coin]
assert socket.if_nameindex()==[(1,'lo')] and __debug__
class RpcFailure(Exception): pass
def call(name,*params):
    cookie=base64.b64encode((chain/'.cookie').read_bytes().strip()).decode()
    h=http.client.HTTPConnection('127.0.0.1',22618,timeout=55)
    try:
        h.request('POST','/',json.dumps(dict(jsonrpc='1.0',id=1,method=name,params=params)),
                  {'Authorization':'Basic '+cookie,'Content-Type':'application/json'})
        r=json.load(h.getresponse(),parse_float=Decimal)
        if r['error']: raise RpcFailure(name,r['error']['code'],r['error']['message'][:135])
        return r['result']
    finally: h.close()
def guard():
    info=call('getnetworkinfo')
    assert info['connections']==0 and not info['networkactive'] and not call('getpeerinfo')
    bc=call('getblockchaininfo')
    assert bc['chain']=='regtest'
    print(info['subversion'],'regtest height',bc['blocks'],'peers 0 active false',flush=True)
def run():
    rows=json.loads((root/('policies-'+coin+'.json')).read_text())
    assert call('getblockcount')==0
    baseline=rows[0]['address']
    assert call('validateaddress',baseline)['isvalid']
    now=int(time.time())
    call('setmocktime',now)
    call('generatetoaddress',10,baseline)
    desc=Counter()
    for r in rows:
        address=r['address']
        x=call('validateaddress',address)
        assert x['isvalid'] and x['scriptPubKey']==r['scriptPubKey'],r['tag']
        if r['descriptor'].startswith('raw('):
            desc['raw']+=1
        else:
            try:
                addrs=call('deriveaddresses',r['descriptor'])
                assert addrs==[address], r['tag']
                desc['match']+=1
            except RpcFailure as ex:
                print('descriptor refused',r['tag'],ex)
                desc['refused']+=1
        blockid=call('generatetoaddress',1,address)[0]
        prev=call('getblock',blockid,2)['tx'][0]
        matches=[x for x in prev['vout'] if x['scriptPubKey']['hex']==r['scriptPubKey']]
        assert matches, r['tag']
        out=matches[0]
        r.update(txid=prev['txid'],index=out['n'],amount=int(out['value']*100_000_000))
    print('funded',len(rows),'descriptors',dict(desc),flush=True)
    call('generatetoaddress',115,baseline)
    call('setmocktime',now+3600)
    call('generatetoaddress',12,baseline)
    print('Time elapsed',call('getbestblockhash') and call('getblockchaininfo').get('mediantime'))
    checks=json.loads(subprocess.check_output(['node',str(root/'witnesses.mjs')],text=True,input=json.dumps(rows)))
    counts=Counter()
    for item,row in zip(checks,rows,strict=True):
        assert row['tag']==item['tag']
        outcomes=Counter()
        for tx in item['txs']:
            try:
                test=call('testmempoolaccept',[tx['hex']])[0]
                reason='ok' if test['allowed'] else test.get('reject-reason','refused')
            except RpcFailure as ex:
                reason=str(ex)
            outcomes[reason]+=1
            counts[reason]+=1
        print(item['tag'],dict(outcomes))
        if outcomes['ok']==len(item['txs']): counts['all candidates passed']+=1
        if outcomes['ok']>0: counts['spendable rows']+=1
    assert call('getrawmempool')==[]
    print(json.dumps(dict(rows=len(rows),candidates=sum(len(x['txs']) for x in checks),counts=counts)))
    assert counts['all candidates passed']==len(rows)
    assert not desc['refused'], 'Descriptor interoperability failure'
with tempfile.TemporaryDirectory(prefix='local-regtest-',dir=base) as tmp:
    chain=Path(tmp)/'regtest'
    opts='-regtest -networkactive=0 -connect=0 -listen=0 -dns=0 -dnsseed=0 -discover=0 -maxconnections=0 -listenonion=0 -disablewallet=1 -server=1 -rpcbind=127.0.0.1 -rpcallowip=127.0.0.1 -rpcport=22618 -printtoconsole=0 -dbcache=32 -par=1 -persistmempool=0'
    proc=subprocess.Popen([daemon,'-datadir='+tmp,*opts.split()],cwd=tmp,env={'HOME':tmp,'PATH':'/usr/bin:/bin','LC_ALL':'C'})
    try:
        for attempt in range(240):
            if proc.poll() is not None: raise RuntimeError('Core startup')
            try:
                guard()
                break
            except (OSError,RpcFailure): time.sleep(.25)
        else: raise RuntimeError('Core startup timeout')
        run()
    finally:
        if proc.poll() is None:
            try: guard()
            finally:
                try: call('stop')
                except (OSError,RpcFailure): proc.terminate()
                try: proc.wait(timeout=45)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()
                    raise
                print('shutdown',proc.returncode)
                assert proc.returncode==0
