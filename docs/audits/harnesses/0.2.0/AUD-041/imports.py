"""Exercise public exports in a temporary blank watch-only wallet with no peers."""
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
        h.request('POST','/',json.dumps(dict(jsonrpc='1.0',id=1,method=name,params=params[0] if name=="createwallet" else params)),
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
    rows=json.loads((root/('imports-'+coin+'.json')).read_text())
    assert call('getblockcount')==0
    create=dict(wallet_name="multisig-watch-only",disable_private_keys=True,blank=True,load_on_startup=True)
    if coin!='litecoin': create.update(descriptors=True)
    call('createwallet',create)
    assert call('getwalletinfo').get('private_keys_enabled',False)==False
    errors=[]
    for r in rows:
        payload=json.loads(r["json"])
        if coin=="dash":
            method,args=payload['method'],payload['params']
        else:
            method='importmulti' if coin=='litecoin' else 'importdescriptors'
            args=[payload]
        assert method in ['importmulti','importdescriptors']
        try:
            result=call(method,*args)
            addresses=r["addresses"] if 'addresses' in r else [r['address']]
            recognized=[]
            for a in addresses:
                info=call("getaddressinfo",a)
                recognized.append(bool(info.get('ismine') or info.get('iswatchonly')))
            success=all(e['success'] for e in result)
            print(r['tag'],method,success,recognized,[e.get("error",{}).get("message","")[:99] for e in result if not e['success']],flush=True)
            if not success or not all(recognized): errors.append(r['tag'])
        except RpcFailure as e:
            print('rpc',r['tag'],e)
            errors.append(r['tag'])
    print('rows',len(rows),'failed',errors)
    assert not errors
with tempfile.TemporaryDirectory(prefix='local-regtest-',dir=base) as tmp:
    chain=Path(tmp)/'regtest'
    opts='-regtest -networkactive=0 -connect=0 -listen=0 -dns=0 -dnsseed=0 -discover=0 -maxconnections=0 -listenonion=0 -server=1 -rpcbind=127.0.0.1 -rpcallowip=127.0.0.1 -rpcport=22618 -printtoconsole=0 -dbcache=32 -par=1 -persistmempool=0'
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
