"""Additional import limits and descriptor controls. Run next to imports.py."""
from pathlib import Path
import sys
basefile=Path(__file__).with_name('imports.py')
common,runner=basefile.read_text().split('with tempfile.TemporaryDirectory',1)
exec(compile(common.replace('imports-', 'boundary-'),str(basefile),'exec'))
if coin=='bitcoin':
    def run():
        key=json.loads((root/'policies-bitcoin.json').read_text())[0]['req']['publicKeys'][0][2:]
        internal='50929b74c1a04954b78b4b6035e97a5e078a5a0f28ec96d547bfee9ace803ac0'
        for fn in ['pk','pkh']:
            d='tr('+internal+','+fn+'('+key+'))'
            info=call('getdescriptorinfo',d)
            print(fn,info['issolvable'],call('deriveaddresses',info['descriptor']))
exec(compile('with tempfile.TemporaryDirectory'+runner,str(basefile),'exec'))
