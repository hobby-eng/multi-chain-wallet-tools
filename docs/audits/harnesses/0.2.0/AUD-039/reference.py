"""Offline, synthetic cross-check. Run only in a fresh loopback-only network namespace."""
import base64, collections, hashlib, http.client, json, os, socket, subprocess, sys, tempfile, time
from pathlib import Path
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec, utils

coin = sys.argv[1]
base = Path('../workingspace/wallet-aud039-core').resolve()
daemon = base / dict(bitcoin='bitcoin-32.1/bin/bitcoind', litecoin='litecoin-0.21.5.8/bin/litecoind',
                     dash='dashcore-24.0.7/bin/dashd')[coin]
cases = json.loads(Path(__file__).with_name(coin+'.json').read_text())
totals = collections.Counter()
errors = []
class RPCError(Exception):
    pass
def rpc(method, *params):
    auth = base64.b64encode((datadir/'.cookie').read_bytes().strip()).decode()
    h = http.client.HTTPConnection('127.0.0.1', 21583, timeout=15)
    try:
        h.request('POST', '/', json.dumps(dict(jsonrpc='1.0', id=1, method=method, params=params)),
                  {'Authorization':'Basic '+auth, 'Content-Type':'application/json'})
        r = json.load(h.getresponse())
        if r['error']:
            raise RPCError(method, r['error']['code'], r['error']['message'][:80])
        return r['result']
    finally:
        h.close()
def guard():
    info = rpc('getnetworkinfo')
    state = [info['connections'],info['networkactive'],len(rpc('getpeerinfo')),rpc('getblockcount')]
    print(info['subversion'], 'connections,active,peers,height',state,flush=True)
    if state != [0,False,0,0]:
        raise RuntimeError('Unexpected node activity')
def check(ok, title, context):
    totals[title] += 1
    if not ok:
        errors.append([title,context])
def le(v,size=4):
    return int(v).to_bytes(size,'little')
def sha2(data):
    return hashlib.sha256(hashlib.sha256(data).digest()).digest()
def varbytes(b):
    assert len(b)<253
    return bytes([len(b)])+b
def signatures(psbt, row):
    # Re-serialize SIGHASH_ALL independently from the daemon's decoded standard transaction.
    tx=psbt['tx']
    version, lock = le(tx['version']),le(tx['locktime'])
    refs=[bytes.fromhex(i['txid'])[::-1]+le(i['vout']) for i in tx['vin']]
    seq=[le(i['sequence']) for i in tx['vin']]
    outs=b''.join(le(amount,8)+varbytes(bytes.fromhex(o['scriptPubKey']['hex']))
                  for amount,o in zip([120000,79000],tx['vout'],strict=True))
    legacy=row['wrapper']=='legacy'
    for j,inp in enumerate(psbt['inputs']):
        script=varbytes(bytes.fromhex(inp['redeem_script' if legacy else 'witness_script']['hex']))
        if legacy:
            body=b'\x02'+b''.join(refs[i]+(script if j==i else b'\0')+seq[i] for i in range(2))+b'\x02'+outs
        else:
            body=sha2(b''.join(refs))+sha2(b''.join(seq))+refs[j]+script+le(100000,8)+seq[j]+sha2(outs)
        digest=sha2(version+body+lock+le(1))
        assert len(inp['partial_signatures'])==row['m']
        for pub,sig in inp['partial_signatures'].items():
            k=ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256K1(),bytes.fromhex(pub))
            der=bytes.fromhex(sig)
            assert der[-1]==1
            mode=ec.ECDSA(utils.Prehashed(hashes.SHA256()))
            k.verify(der[:-1],digest,mode)
            totals['ECDSA verified']+=1
            try:
                k.verify(der[:-1],bytes(32),mode)
            except InvalidSignature:
                totals['changed digest refused']+=1
            else:
                raise AssertionError('Invalid signature accepted')
def run():
    can={l.split()[0] for l in rpc('help').splitlines() if l and not l.startswith('=')}
    print('RPC',sorted(can.intersection({'getdescriptorinfo','deriveaddresses','createmultisig','verifymessage','combinepsbt','finalizepsbt','decodepsbt'})))
    for category in ['accepted','refused']:
        for i,item in enumerate(cases[category]):
            try:
                rpc('decodepsbt',item)
                decoded=True
            except RPCError as exc:
                if exc.args[1]==-32601: raise
                decoded=False
            check(decoded==(category=='accepted'),category,i)
    for edit in ['', '!']:
        check(rpc('verifymessage',cases['address'],cases['signature'],cases['message']+edit)==(not edit),'message',edit)
    for r in cases['policies']:
        try:
            rpc('getdescriptorinfo',r['descriptor'])
            ok=rpc('deriveaddresses',r['descriptor'])==[r['address']]
            check(ok and not r['shift'],'valid hashlock',r['fn'])
        except RPCError as exc:
            check(exc.args[1] in (-5,-8) and r['shift']!=0,'refused hashlock',r['fn'])
    for i,row in enumerate(cases['wallets']):
        w=row['wrapper']
        try:
            if 'deriveaddresses' in can:
                addrs=rpc('deriveaddresses',row['descriptor'],[0,1])
                check(addrs==row['addresses'],'derive '+w,i)
            else:
                totals['derive unavailable']+=1
            if 'pubs' in row and 'createmultisig' in can:
                for pubs,addr in zip(row['pubs'],row['addresses'],strict=True):
                    args=[] if coin=='dash' else ['legacy' if w=='p2sh' else 'bech32']
                    check(rpc('createmultisig',row['m'],pubs,*args)['address']==addr,'explicit '+w,i)
        except RPCError as exc:
            errors.append(['wallet',i,w,exc.args])
    tap = json.loads(Path(__file__).with_name('tap.json').read_text()) if coin=='bitcoin' else []
    for i,row in enumerate(cases['spends']+tap):
        try:
            try:
                rpc('decodepsbt',row['v2'])
                totals['node accepts v2']+=1
            except RPCError:
                totals['node refuses v2']+=1
            p=row['parts']
            incomplete=rpc('combinepsbt',p[:-1]) if len(p)>1 else row['unsigned']
            check(not rpc('finalizepsbt',incomplete)['complete'],'below threshold',i)
            combined=rpc('combinepsbt',p)
            decoded=rpc('decodepsbt',combined)
            if 'wrapper' in row:
                signatures(decoded,row)
            final=rpc('finalizepsbt',combined)
            check(final['complete'] and final.get('hex')==row['hex'],'final bytes',i)
            raw=rpc('decoderawtransaction',row['hex'])
            if coin=='bitcoin':
                v2=rpc('finalizepsbt',row['v2'])
                check(v2['complete'] and v2.get('hex')==row['hex'],'final v2 bytes',i)
            check(len(raw['vin'])==len(raw['vout'])==2,'two inputs and outputs',i)
        except (RPCError, KeyError) as exc:
            errors.append(['spend',i,exc.args])
    print(json.dumps(dict(counts=totals, mismatches=len(errors), examples=errors[:6])))
    if errors: raise SystemExit(1)
if not __debug__ or socket.if_nameindex()!=[(1,'lo')]:
    raise RuntimeError('Use the isolated runner with assertions enabled')
with tempfile.TemporaryDirectory(prefix='node-',dir=base) as folder:
    datadir=Path(folder)
    opts='-networkactive=0 -connect=0 -listen=0 -dns=0 -dnsseed=0 -discover=0 -maxconnections=0 -listenonion=0 -disablewallet=1 -server=1 -rpcbind=127.0.0.1 -rpcallowip=127.0.0.1 -rpcport=21583 -printtoconsole=0 -dbcache=32 -par=1 -persistmempool=0'
    proc=subprocess.Popen([daemon,'-datadir='+folder,*opts.split()],cwd=folder,env={'HOME':folder,'PATH':'/usr/bin:/bin','LC_ALL':'C'})
    try:
        for attempt in range(360):
            if proc.poll() is not None: raise RuntimeError('Core exited at startup')
            try:
                guard()
                break
            except (OSError,RPCError):
                time.sleep(.25)
        else:
            raise RuntimeError('Core startup timeout')
        run()
    finally:
        if proc.poll() is None:
            try: guard()
            finally:
                try: rpc('stop')
                except (OSError,RPCError): proc.terminate()
                try: proc.wait(timeout=45)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()
                    raise
                print('shutdown',proc.returncode)
                assert proc.returncode==0
