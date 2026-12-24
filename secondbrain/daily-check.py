"""No account, scheduler registration, browser or real workspace. Run from a reviewed writable copy."""
import datetime as dt, importlib.util, json, os, plistlib, sqlite3, tempfile
from pathlib import Path
from unittest.mock import patch
os.umask(0o077)
root=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('daily',root/'daily.py')
d=importlib.util.module_from_spec(spec)
spec.loader.exec_module(d)
h=d.h
app=d.module('start')
def run(folder):
    day=dt.date(2026,5,8)
    addr='friend@example.org'
    u=dict(id='a',name='Morgan',topics='Workshop',paused=False)
    p=dict(people=[u,dict(id='b',name='Morgan',paused=False)],notes=[],rest='')
    def save():
        con=app.open_store(folder)
        with con:
            con.execute("INSERT OR REPLACE INTO workspace VALUES('personal',1,?)",(json.dumps(p),))
        con.close()
    save()
    # Never touch the real home, including the permission store.
    db=d.open_db(folder)
    def record(id,date,words,role='direct',party=addr):
        return h.record(id,date,party,role,'Workshop',words)
    def call(op,**kw):
        return d.api(folder,dict(op='daily_'+op,**kw),p)
    def items():
        return call('status')['items']
    def check(date=day):
        return d.cycle(folder,date,date)
    origin='jsonl:'+h.key('')
    h.ingest(db,'Letters',origin,[record('a1','2021-06-02','I will bring the long ladder.','me'),
        record('a2','2026-05-07','We got the ladder. Bring a wrench instead.'),
        record('a3','2026-05-08','Unverified group?','group'),record('a4','2026-05-08','Invented?','assistant'),
        record('a5','2026-05-08','Calendar?','calendar'),record('a6',None,'Unknown date?'),
        record('a7','2026-05-08','Unconfirmed?','direct','other@example.org')])
    h.service(db,dict(op='link',who='a',src='Letters',party=addr),p['people'])
    assert check()=='off' and not items()
    d.subscribe(db,folder,'Letters')
    assert check()=='reviewed' and check()=='already checked'
    hit=items()[0]
    assert hit['who']=='a' and hit['kind']=='change' and hit['prior']['stamp']=='2021-06-02' and hit['tag']=='ladder'
    assert not call('status',who='b')['items']
    assert len(items())==1 and 'instead' in hit['now']['excerpt']
    calls=[]
    def fake(settings,q,hits):
        calls.append(hits)
        return [dict(id=hits[0]['id'],text='The plan changed.',quote='Bring a wrench')]
    d.interpret(db,folder,p,day,fake)
    assert not calls
    d.configure_model(db,folder,'Letters','private-test')
    d.interpret(db,folder,p,day,fake)
    d.interpret(db,folder,p,day,fake)
    assert len(calls)==1 and len(calls[0])==2 and items()[0]['claims']
    call('modeloff',src='Letters')
    assert not items()[0]['claims']
    u['paused']=True
    assert not items()
    u['paused']=False
    p['rest']='2099-01-01'
    assert not items()
    p['rest']=''
    call('vote',id=hit['now']['id'],choice='less')
    assert not items()
    call('vote',id=hit['now']['id'],choice='undo')
    assert items()
    call('vote',id=hit['now']['id'],choice='useful')
    assert not items()
    h.ingest(db,'Letters',origin,[record('a8','2026-05-09','We finally fixed the ladder.')])
    assert check(day+dt.timedelta(days=1))=='reviewed'
    assert db.execute("SELECT weight FROM ideas WHERE kind='change'").fetchone()[0]>=34
    assert items()[0]['now']['stamp']=='2026-05-09'
    call('pause',src='Letters')
    assert not items()
    call('resume',src='Letters')
    assert call('status')['status'][0]['enabled']==1
    call('stop',src='Letters')
    assert not items()
    assert db.execute("SELECT count(*) FROM items WHERE src='Letters'").fetchone()[0]==8
    p['work']=[dict(id='bench',title='Blue Bench',who=['a'],done=False,later='')]
    save()
    h.ingest(db,'Writing','notes',[record('p1','2026-05-07','Blue Bench needs longer hinges.','me',''),
        record('p2','2026-05-07','Blue Bench is finished.','assistant','')])
    d.subscribe(db,folder,'Writing')
    check()
    assert items()[0]['project']=='bench' and len(items())==1
    p['work'][0]['done']=True
    assert not items()
    call('stop',src='Writing')
    print('Optional local interpretation, draft clearing, owner project match and closure passed.')
    with d.single(folder) as locked:
        assert locked and check()=='busy'
    print('Off by default, day rollover, deduplication, years, namesakes, pause, feedback, undo, stop and lock passed.')
    h.ingest(db,'Pier','fiction',[record('p3','2026-05-10','I will bring a projector.','me')])
    h.service(db,dict(op='link',who='a',src='Pier',party=addr),p['people'])
    d.subscribe(db,folder,'Pier')
    d.cycle(folder,d.today(),d.today())
    previous=items()[0]['now']['id']
    call('vote',id=previous,choice='useful')
    h.ingest(db,'Pier','fiction',[record('p4','2026-05-11','No need to pack it. Can you bring a screen?')])
    with patch.object(d,'today',return_value=dt.date(2026,5,11)):
        d.cycle(folder,d.today(),d.today())
        follow=items()[0]
        assert follow['prior']['id']==previous and follow['kind']=='change'
    with patch.object(d,'today',return_value=dt.date(2026,5,12)):
        d.cycle(folder,d.today(),d.today())
        assert not items() and call('status',who='a')['items']
    call('stop',src='Pier')
    print('Helpful preserves earlier evidence. Changed plan paired. Unchanged next morning stayed quiet.')
    if os.name=='posix':
        file=folder.parent/'selected.jsonl'
        grant='only-for-this-test'
        def add(src,lane,**cfg):
            d.save_grant(d.permit(folder,src),dict(owner='',generation=grant,kind=lane,**cfg))
            d.subscribe(db,folder,src,lane,cfg.get('start',''),grant)
        add('Letters','jsonl',file=str(file))
        file.write_text(json.dumps(dict(id='new',party=addr,role='me',text='I will repair a hinge.',date='2026-05-10'))+'\n{',encoding='utf8')
        assert check()=='partial'
        assert not db.execute("SELECT id FROM items WHERE ref='new'").fetchone()
        file.write_text(file.read_text(encoding='utf8').splitlines()[0]+'\n',encoding='utf8')
        assert check(day+dt.timedelta(days=3))=='reviewed'
        assert db.execute("SELECT count(*) FROM items WHERE ref='new'").fetchone()[0]==1
        assert d.cycle(folder,day,day,force=True)=='reviewed'
        call('stop',src='Letters')
        assert not d.permit(folder,'Letters').exists()
        h.ingest(db,'Events','calendar:'+h.key(''),[])
        add('Events','calendar',start='2026-05-04',client={},refresh='fiction',limit=50)
        reads=[]
        def google(*args):
            def get(url,params):
                stamp=params['timeMin'][:10]
                reads.append(stamp)
                if stamp=='2026-05-05' and len(reads)==2:
                    raise ValueError('Simulated offline day')
                return dict(items=[dict(id=stamp,summary='Meeting?',start=dict(date=stamp))])
            return get,'fiction'
        assert d.cycle(folder,day,day,google)=='partial'
        r=call('status')['status'][0]
        assert r['through']=='2026-05-05' and not r['success']
        assert d.cycle(folder,day,day,google,force=True)=='reviewed'
        assert len(reads)==5 and reads.count('2026-05-05')==2 and reads.count('2026-05-04')==1
        assert not items()
        call('pause',src='Events')
        assert d.cycle(folder,day,day,google)=='off'
        call('stop',src='Events')
        print('Malformed file rollback, retry, calendar context, missed days, interrupted window and grant removal passed.')
        mac=d.plan(folder,7,'darwin',folder.parent)
        obj=plistlib.loads(next(iter(mac[0].values())).encode())
        assert obj['StartCalendarInterval']['Hour']==7 and obj['ProgramArguments'][-1]==str(folder)
    linux=d.plan(folder,7,'linux',folder.parent)
    assert 'Persistent=true' in ''.join(linux[0].values())
    win=d.plan(folder,7,'win32',folder.parent)
    assert '07:00' in win[1][0]
    db.close()
    print('Scheduler definitions checked only. No system task installed.')
if __name__=='__main__':
    if not __debug__:
        raise SystemExit('Enable assertions.')
    with tempfile.TemporaryDirectory(dir=root,prefix='fiction-') as t:
        with patch.object(Path,'home',return_value=Path(t)),patch.object(d,'today',return_value=dt.date(2026,5,10)):
            run(Path(t)/'private example')
        example=Path(t)/'demo'
        app.guided_example(example)
        app.sample_review(example)
        r=d.api(example,dict(op='daily_status'),d.workspace(example))
        assert 'wrench' in r['items'][0]['now']['excerpt'] and 'ladder' in r['items'][0]['prior']['excerpt']
        print('Guided daily example passed.')
