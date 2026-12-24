"""Browser-free library tests. Use --large for 427,060 synthetic records."""
import argparse, base64, importlib.util, json, sqlite3, tempfile, time, os
from pathlib import Path
root=Path(__file__).resolve().parent
os.umask(0o077)
def load(name):
    spec=importlib.util.spec_from_file_location(name,root/(name+'.py'))
    m=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m
h=load('history')
def check(tmp,large):
    db=h.database(tmp)
    people=[dict(id='one',name='Sam',paused=False),dict(id='two',name='Sam',paused=False)]
    def call(op,**kw):
        return h.service(db,dict(op=op,**kw),people)
    def row(i):
        return h.record(str(i),'%04d-04-13'%(2005+i%20),'sam@one.example' if i%2==0 else 'sam@two.example',
          'direct' if i%3 else 'me','Repair day','The blue hinge was moved to the north gate.' if i==0 else
          'Correction. The blue hinge belongs on the red door.' if i==20 else 'Meet at the workshop for the bicycle repair on day '+str(i))
    total=427060 if large else 100
    tick=time.monotonic()
    counts=h.ingest(db,'Mail','mail',(row(i) for i in range(total)))
    assert counts['added']==total
    print('Indexed',total,'synthetic messages in',round(time.monotonic()-tick,2),'seconds.',flush=True)
    assert h.ingest(db,'Mail','mail',[row(1)])['duplicate']==1
    assert h.ingest(db,'Mail','mail',[h.record('1',None,'','group','','Changed')])['changed']==1
    a=call('search',src='Mail',text='blue hinge')
    assert a['total']==2 and 'red door' in a['hits'][0]['excerpt']
    assert len(call('search',src='Mail')['series'])==20
    samples=call('search',src='Mail',view='years')
    assert samples['available']==40 and [x['stamp'][:4] for x in samples['hits'][:3:2]]==['2024','2005']
    assert len(call('search',src='Mail',view='years',offset=36)['hits'])==4
    assert call('search',src='Mail',view='promises')['total']==0
    for name,party in [('one','sam@one.example'),('two','sam@two.example')]:
        call('link',who=name,src='Mail',party=party)
    assert call('search',who='two',text='blue hinge')['total']==0
    h.ingest(db,'Chat','chat',[h.record('z','2025-01-11','abc','direct','Workshop','The blue hinge was installed.')])
    call('link',who='one',src='Chat',party='abc')
    assert call('search',who='one',text='blue hinge')['total']==3
    assert call('search',who='one',since='2025-01-01')['total']==1
    assert call('search',who='one',until='2004-12-31')['total']==0
    pid=a['hits'][0]['id']
    assert call('read',id=pid)['person']=='one'
    people[0]['paused']=True
    assert not call('search',src='Mail',text='hinge')['total']
    try:
        call('read',id=pid)
        assert False
    except ValueError:
        pass
    people[0]['paused']=False
    call('setup',name='Guide',style='Short',model='example')
    def mock(payload):
        assert payload['stream'] is False and 'tools' not in payload
        return {'message':{'content':json.dumps({'claims':[dict(id=pid,text='Check the later update.',quote='red door'),
           dict(id=pid,text='Unsupported',quote='never appeared'),dict(id=99999,text='Wrong source',quote='red door')]})}}
    assert len(h.model_answer(h.prefs(db),'Which door?',a['hits'],mock))==1
    try:
        call('search',src='Mail',propose=True,question='hi')
        assert False
    except ValueError:
        pass
    call('ignore',id=pid)
    assert h.ingest(db,'Mail','mail',[row(20)])['ignored']==1
    assert call('search',src='Mail',text='blue hinge')['total']==1
    call('unlink',who='one',src='Mail',party='sam@one.example')
    assert call('search',who='one')['total']==1
    def broken():
        yield row(total+1)
        raise ValueError()
    try:
        h.ingest(db,'Mail','mail',broken())
        assert False
    except ValueError:
        pass
    assert call('search',src='Mail')['total']==total-1
    print('Passed dates, namesakes, two sources, pause, exclusion, model quote validation, replay and rollback.',flush=True)
    f=tmp/'fiction.json'
    def convert(data,kind):
        f.write_text(json.dumps(data),encoding='utf8')
        return list(h.exports(f,kind,'Owner'))
    assert convert({'participants':[{'name':'Owner'},{'name':'Friend'}],'messages':[{'sender_name':'Friend','content':'hello','timestamp_ms':1650000000000}]},'messenger')[0][3]=='direct'
    assert convert({'participants':[{'name':'Owner'},{'name':'Sam'},{'name':'Sam'}],'messages':[{'sender_name':'Sam','content':'hello'}]},'messenger')[0][3]=='group'
    for flag in ({'thread_type':'RegularGroup'},{'is_group_thread':True},{'is_group':True}):
        msg=convert(dict(participants=[{'name':'Owner'},{'name':'Friend'}],messages=[dict(sender_name='Friend',content='hello')],**flag),'messenger')[0]
        assert msg[3]=='group' and not msg[2]
    h.ingest(db,'Club','file',[h.record('msg1','2017-04-01','friend','me','Build','I will bring the steel bolts.')])
    assert call('search',src='Club',text='What did I agree to bring?')['total']==1
    assert not call('search',src='Club',text='hardware')['total']
    call('setup',name='Guide',style='Short',terms='hardware bolts screws',model='')
    assert call('search',src='Club',text='hardware')['total']==1
    h.ingest(db,'Club','file',[h.record('msg1','2017-04-01','','group','Build','Changed message')])
    assert not call('search',src='Club',text='What did I agree to bring?')['total']
    assert call('search',src='Club',role='group')['hits'][0]['excerpt']=='I will bring the steel bolts.'
    assert convert([dict(chat_messages=[dict(uuid='reply',sender='assistant',text='Draft')])],'claude')[0][3]=='assistant'
    assert len(convert([dict(current_node='a',mapping={'a':dict(message=dict(id='1',author=dict(role='user'),content=dict(parts=['Yes']))),'unused':{}})],'chatgpt'))==1
    msg=b'From: Sam <friend@example.org>\nTo: owner@example.org\nSubject: Club\nDate: Sat, 1 Jan 2022 10:00:00 +0000\n\nHi\n'
    f.write_bytes(b'From owner Sat Jan  1 10:00:00 2022\n'+msg)
    assert list(h.exports(f,'mbox','owner@example.org'))[0][2]=='friend@example.org'
    f.write_text(json.dumps(dict(id='one',text='Test'))+'\n')
    assert list(h.exports(f,'jsonl',''))[0][3]=='context'
    def api(url,params):
        if url.endswith('events'):
            return dict(items=[dict(id='3',start=dict(date='2022-01-05'),summary='Plan')])
        if url.endswith('messages'):
            if params.get('pageToken'):
                return dict(messages=[dict(id='b')])
            return dict(messages=[dict(id='a')],nextPageToken='more')
        return dict(raw=base64.urlsafe_b64encode(msg).decode(),internalDate='1641031200000')
    def pull(kind,limit):
        return list(h.google_rows(api,kind,'owner@example.org','2022-01-01','2022-02-01',limit))
    assert len(pull('gmail',2))==2 and pull('calendar',2)[0][3]=='calendar'
    try:
        pull('gmail',1)
        assert False
    except ValueError:
        pass
    db.close()
    db=h.database(tmp)
    assert h.prefs(db)['name']=='Guide'
    db.close()
    print('Passed five export formats, simulated Gmail pagination, cap, calendar and preferences after restart.')
    app=load('start')
    example=tmp/'linked-example'
    app.guided_example(example)
    with app.test_session(example) as server:
        data=app.exchange(server,'personal')
        assert data['rev']==1 and data['data']['people'][0]['id']=='sky'
        linked=app.exchange(server,'personal',dict(rev=1,history=dict(op='search',who='sky',view='years')))
        assert len(linked['hits'])==5
        assert linked['total']==5 and len(linked['series'])==4
    with app.test_session(tmp) as server:
        app.exchange(server,'practice',{'rev':0,'history':{'op':'info'}},expected=403)
        app.exchange(server,'personal',{'rev':1,'history':{'op':'info'}},expected=409)
        r=app.exchange(server,'personal',{'rev':0,'history':{'op':'search','src':'Chat'}})
        assert r['total']==0
        r=app.exchange(server,'personal',{'rev':0,'history':{'op':'info'}})
        assert not r['model'] and not r['links']
    print('Passed personal-only loopback checks. No sign-in, browser, real model or private data used.')
if __name__=='__main__':
    if not __debug__:
        raise SystemExit('Run without optimization to keep assertions enabled.')
    p=argparse.ArgumentParser()
    p.add_argument('--large',action='store_true')
    args=p.parse_args()
    with tempfile.TemporaryDirectory(dir=root,prefix='fiction-') as temp:
        check(Path(temp),args.large)
