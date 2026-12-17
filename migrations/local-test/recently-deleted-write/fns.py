"""Function text as the template database has it, and a checked patcher."""
import os, subprocess
PSQL = os.environ.get('PSQL', 'psql')
def load(db):
    out = subprocess.run([PSQL, db, '-At', '-c', "select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')'||chr(1)||pg_get_functiondef(p.oid)||chr(2) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','student_submit','fv_private') and p.prokind='f'"], capture_output=True, text=True, check=True).stdout
    d = {}
    for part in out.split('\x02'):
        if '\x01' in part:
            k, v = part.split('\x01', 1); d[k.strip()] = v
    return d
class Fn:
    def __init__(self, defs, name):
        hits = [k for k in defs if k.split('(')[0] == name]
        if len(hits) != 1: raise SystemExit('%s: %d definitions' % (name, len(hits)))
        self.name, self.text = name, defs[hits[0]]
    def sub(self, old, new, n=1):
        c = self.text.count(old)
        if c != n: raise SystemExit('%s: %r found %d times, expected %d' % (self.name, old[:80], c, n))
        self.text = self.text.replace(old, new); return self
    def sql(self):
        t = self.text.rstrip('\n').rstrip()
        return t + ';\n'
