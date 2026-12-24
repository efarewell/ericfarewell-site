"""Optional daily memory. Default off. No remote model, messages, browser or automatic installation."""
import argparse, contextlib, datetime as dt, importlib.util, json, os, re, sqlite3, sys, time
import plistlib, subprocess, shlex, secrets, threading
from pathlib import Path
from collections import Counter,defaultdict
os.umask(0o077)
ROOT=Path(__file__).resolve().parent

def module(name):
    path=ROOT/(name+'.py')
    if path.is_symlink():
        raise ValueError('Use reviewed local files.')
    spec=importlib.util.spec_from_file_location(name,path)
    m=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m

h=module('history')
def today():
    return dt.date.today()
def utc():
    return dt.datetime.now(dt.timezone.utc).date()
def install_id(folder):
    return h.key(str(folder.resolve()))[:24]

def tables(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS subscriptions(
      src TEXT PRIMARY KEY, lane TEXT, enabled INTEGER, machine TEXT, generation TEXT,
      through TEXT DEFAULT '', success TEXT DEFAULT '', tried TEXT DEFAULT '', state TEXT DEFAULT 'Waiting',
      added INTEGER DEFAULT 0, detail TEXT DEFAULT '',model TEXT DEFAULT '',outcome TEXT DEFAULT '');
    CREATE TABLE IF NOT EXISTS seen_home(item INTEGER PRIMARY KEY,person TEXT,day TEXT);
    CREATE TRIGGER IF NOT EXISTS clear_seen AFTER DELETE ON items BEGIN
      DELETE FROM seen_home WHERE item=old.id;
    END;
    CREATE TABLE IF NOT EXISTS readings(item INTEGER PRIMARY KEY,generation TEXT,person TEXT,older INTEGER,claims TEXT);
    CREATE INDEX IF NOT EXISTS linked_person ON links(person,src,party);
    CREATE TRIGGER IF NOT EXISTS clear_permission AFTER DELETE ON subscriptions BEGIN
      DELETE FROM readings WHERE generation=old.generation;
    END;
    CREATE TABLE IF NOT EXISTS ideas(
      item INTEGER PRIMARY KEY, who TEXT, previous INTEGER, kind TEXT, weight INTEGER, tag TEXT);
    CREATE TABLE IF NOT EXISTS response(
      item INTEGER PRIMARY KEY, who TEXT, kind TEXT, choice TEXT);
    CREATE TRIGGER IF NOT EXISTS forget_daily AFTER DELETE ON sources BEGIN
      DELETE FROM subscriptions WHERE src=old.name;
    END;
    CREATE TRIGGER IF NOT EXISTS trim_daily AFTER DELETE ON items BEGIN
      DELETE FROM ideas WHERE item=old.id OR previous=old.id;
      DELETE FROM readings WHERE item=old.id OR older=old.id;
      DELETE FROM response WHERE item=old.id;
    END;
    CREATE TRIGGER IF NOT EXISTS relink_daily AFTER DELETE ON links BEGIN
      DELETE FROM ideas WHERE who=old.person;
      DELETE FROM readings WHERE person=old.person;
      DELETE FROM response WHERE item IN (SELECT id FROM items WHERE src=old.src AND party=old.party);
      DELETE FROM preferences WHERE k='daily_build';
    END;
    CREATE TRIGGER IF NOT EXISTS new_link_daily AFTER INSERT ON links BEGIN
      DELETE FROM preferences WHERE k='daily_build';
    END;
    """)
def open_db(folder):
    db=h.database(folder)
    tables(db)
    return db

def subscribe(db,folder,src,lane='library',start='',generation=None):
    if not db.execute('SELECT 1 FROM sources WHERE name=?',(src,)).fetchone():
        raise ValueError('Test a manual import and review the source first.')
    with db:
        db.execute('DELETE FROM subscriptions WHERE src=? AND machine<>?',(src,install_id(folder)))
        db.execute('INSERT INTO subscriptions(src,lane,enabled,machine,generation,through) VALUES (?,?,1,?,?,?)',
                   (src,lane,install_id(folder),generation or secrets.token_hex(16),start))

def workspace(folder):
    path=folder/'secondbrain.sqlite'
    if not path.is_file():
        path=folder/'paper-plane.sqlite'
    if path.is_symlink() or not path.is_file():
        return {}
    with contextlib.closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)) as db:
        row=db.execute("SELECT body FROM workspace WHERE id='personal'").fetchone()
        return json.loads(row[0]) if row else {}

def active_users(data):
    return {p['id']:p for p in data.get('people',[]) if p.get('paused') is False}

# Never use group, generated, uncertain, calendar or unlinked text for relationship inferences.
JOIN=""" FROM items i JOIN links l ON l.src=i.src AND l.party=i.party
 JOIN subscriptions s ON s.src=i.src AND s.enabled=1 AND s.machine=?
 WHERE i.role IN ('me','direct') AND i.stamp<>'' AND i.stamp<=? """
stop=set('what when where there before about thanks thank would could have should which never bring with that then really this will today tomorrow from were want please been just around some they them your email message these those into after sent http https need again also like instead'.split())
def terms(text):
    return set(re.findall(r"[^\W\d_]{4,28}",text.casefold()))-stop
def category(r):
    sample=re.split(r'(?m)^(?:>|On .{1,220}wrote:|From:|-----Original Message)',r['words'])[0][:1000].strip().lower()
    if not sample:
        return ''
    if re.search(r"\b(instead|change of plans?|no need|never mind|skip that|all sorted|sorted here|not needed|don['’]t (?:need|bring|pack)|already|finished|resolved|cancelled|canceled|no longer|completed|called off|finally|never mind)\b",sample):
        return 'change'
    if r['role']=='me' and re.search(r"\bi(?:’ll|'ll| will| promised| agreed| owe)\b",sample):
        return 'promise'
    if r['role']=='direct' and '?' in sample:
        return 'question'
    return 'pattern'

def open_projects(data,day):
    users=active_users(data)
    count=Counter(w['title'].strip().casefold() for w in data.get('work',[]))
    return {'project:'+w['id']:w for w in data.get('work',[]) if not w.get('done') and w.get('later','')<=day.isoformat()
            and len(w['title'].strip())>=4 and count[w['title'].strip().casefold()]==1 and all(p in users for p in w['who'])}

AUTHOR=""" FROM items i JOIN subscriptions s ON i.src=s.src AND s.enabled=1 AND s.machine=?
 WHERE i.role='me' AND i.party='' AND i.stamp<>'' AND i.stamp<=? """

def project_candidates(db,folder,data,day):
    # Explicit title matches only. No relationship attribution or automatic edits.
    projects=open_projects(data,day)
    if not projects:
        return []
    recent=(day-dt.timedelta(days=14)).isoformat()
    statements=list(db.execute('SELECT i.id,i.topic,i.stamp,substr(i.words,1,1200) words'+AUTHOR+
        ' AND i.stamp>=? ORDER BY i.stamp DESC,i.id DESC LIMIT 300',(install_id(folder),day.isoformat(),recent)))
    seen=set()
    out=[]
    for item in statements:
        text=(item['topic']+' '+item['words']).casefold()
        matches=[p for p,w in projects.items() if w['title'].strip().casefold() in text]
        if len(matches)!=1 or matches[0] in seen:
            continue
        project=matches[0]
        seen.add(project)
        if db.execute('SELECT 1 FROM response WHERE item=?',(item['id'],)).fetchone():
            continue
        age=(day-dt.date.fromisoformat(item['stamp'])).days
        out.append((item['id'],project,None,'project',30-age,''))
    return out

def learn(db,folder,data,day):
    uid=install_id(folder)
    users=active_users(data)
    recent=(day-dt.timedelta(days=45)).isoformat()
    end=day.isoformat()
    votes=Counter()
    hidden=set()
    for r in db.execute('SELECT r.*'+JOIN.replace(' WHERE',' JOIN response r ON i.id=r.item AND l.person=r.who WHERE'),(uid,end)):
        if r['who'] in users:
            hidden.add(r['item'])
            votes[r['kind']]+=dict(useful=1,less=-1,dismiss=0)[r['choice']]
    vocab={}
    for line in h.prefs(db).get('terms','').split(';'):
        parts=sorted(terms(line))
        for w in parts:
            vocab[w]=parts[0]
    def tokens(r):
        return {vocab.get(w,w) for w in terms(r['words'][:900])}
    candidates=project_candidates(db,folder,data,day)
    projectVotes=db.execute("SELECT coalesce(sum(case choice when 'useful' then 1 when 'less' then -1 else 0 end),0) FROM response WHERE kind='project'").fetchone()[0]
    candidates=[(i,p,o,k,w+min(12,max(-12,4*projectVotes)),t) for i,p,o,k,w,t in candidates]
    linked={x[0] for x in db.execute('SELECT DISTINCT person FROM links')}
    for who in sorted(users.keys() & linked):
        # Bounded even for decades of history. Cross-account evidence needs an explicit link.
        rows=list(db.execute('SELECT i.id,i.stamp,i.role,i.topic,i.src,i.party,substr(i.words,1,1100) words'+JOIN+
            ' AND l.person=? ORDER BY i.stamp DESC,i.id DESC LIMIT 160',(uid,end,who)))
        if not rows:
            continue
        if rows[0]['stamp']<recent:
            # Revisit older context without presenting historical offers as current obligations.
            pool=[x for x in rows if x['role']=='direct' and x['id'] not in hidden]
            if pool and len(pool)>1:
                chosen=pool[(day.toordinal()+int(h.key(who)[:5],16))%len(pool)]
                words=tokens(chosen)
                for older in pool:
                    common=tokens(older)&words
                    if common and older['stamp']!=chosen['stamp']:
                        a,b=sorted([older,chosen],key=lambda x:x['stamp'])
                        candidates.append((b['id'],who,a['id'],'memory',1,sorted(common)[0]))
                        break
            continue
        seen=set()
        indexed=[tokens(r) for r in rows]
        def same_thread(a,b):
            return (a['src']==b['src'] and a['party']==b['party'] and a['topic']==b['topic'] and
                0<=(dt.date.fromisoformat(a['stamp'])-dt.date.fromisoformat(b['stamp'])).days<=14)
        def follows(a,b):
            if a['role']!='direct' or category(b)!='promise' or not same_thread(a,b):
                return False
            # Proximity alone can't explain a change of subject.
            cue=re.search(r"\b(instead|no need|don't bring|don’t bring|don’t pack|don't pack|no longer need|never mind|sorted here|skip that|we have one|we found one|could you bring|can you bring)\b",a['words'][:400].casefold())
            return bool(cue or (tokens(a)&tokens(b) and category(a) in ('question','change')))
        for i,row in enumerate(rows[:24]):
            if row['stamp']<recent:
                break
            kind=category(row)
            reply=next((old for old in rows[i+1:i+7] if follows(row,old)),None)
            if reply and kind!='change':
                kind='reply'
            if not kind or kind in seen:
                continue
            seen.add(kind)
            if row['id'] in hidden:
                continue
            prior=None
            tag=''
            for j in range(i+1,len(rows)):
                common=indexed[i]&indexed[j]
                if common and rows[j]['stamp']!=row['stamp']:
                    tag=sorted(common,key=lambda x:(-len(x),x))[0]
                    prior=rows[j]['id']
                    break
            if reply:
                # Feedback controls which item leads, never which evidence still exists.
                prior=reply['id']
                overlap=indexed[i]&tokens(reply)
                tag=sorted(overlap,key=lambda x:(-len(x),x))[0] if overlap else ''
            if kind=='pattern' and not prior:
                continue
            if kind in ('question','promise') and any(
                (same_thread(newer,row) and ((kind=='question' and (newer['role']=='me' or category(newer)=='change')) or follows(newer,row) or (category(newer)=='change' and tokens(newer)&tokens(row)))) for newer in rows[:i]):
                continue
            age=(day-dt.date.fromisoformat(row['stamp'])).days
            if age>14 and kind!='pattern':
                continue
            weight={'reply':28,'change':30,'promise':27,'question':24,'pattern':19}[kind]
            weight+=max(-12,min(12,votes[kind]*4))-age+(4 if prior else 0)
            candidates.append((row['id'],who,prior,kind,weight,tag))
    with db:
        db.execute('DELETE FROM ideas')
        db.executemany('INSERT INTO ideas VALUES(?,?,?,?,?,?)',candidates)
        db.execute("INSERT OR REPLACE INTO preferences VALUES('daily_build',?)",(end,))

def cards(db,folder,data,day,who=''):
    users=active_users(data)
    if not who and data.get('rest','')>=day.isoformat():
        return []
    projects=open_projects(data,day)
    copied={n['id'] for n in data.get('notes',[])}
    seen=set()
    out=[]
    params=(install_id(folder),day.isoformat())
    def read(id,p):
        return db.execute('SELECT i.*'+JOIN+' AND i.id=? AND l.person=?',params+(id,p)).fetchone()
    for r in db.execute('SELECT * FROM ideas WHERE item NOT IN (SELECT item FROM response) ORDER BY weight DESC,item DESC'):
        p=r['who']
        if (p not in users and p not in projects) or (who and p!=who) or (not who and p in seen):
            continue
        if not who and db.execute('SELECT 1 FROM seen_home WHERE item=? AND person=? AND day<?',(r['item'],p,day.isoformat())).fetchone():
            continue
        if p in projects:
            row=db.execute('SELECT i.*'+AUTHOR+' AND i.id=?',params+(r['item'],)).fetchone()
            if row and projects[p]['title'].strip().casefold() not in (row['topic']+' '+row['words'][:1200]).casefold():
                continue
        else:
            row=read(r['item'],p)
        if not row:
            continue
        if r['kind']!='memory' and (day-dt.date.fromisoformat(row['stamp'])).days>(45 if r['kind']=='pattern' else 14):
            continue
        x=h.passage(row)
        if 'arc-'+x['ref'] in copied:
            continue
        old=read(r['previous'],p) if r['previous'] else None
        if r['previous'] and not old:
            continue
        reading=db.execute('SELECT claims FROM readings WHERE item=? AND person=? AND older IN (-1,?)',
                           (row['id'],p,old['id'] if old else -1)).fetchone()
        out.append(dict(who=p if p in users else '',project=projects[p]['id'] if p in projects else '',kind=r['kind'],now=x,claims=json.loads(reading[0]) if reading else [],prior=h.passage(old) if old else None,tag=r['tag']))
        seen.add(p)
        if len(out)>=3:
            break
    return out

# The owner can narrow access from the UI. A file path or renewable account can only be granted locally in the terminal.
def api(folder,v,data):
    if v['op']=='daily_status' and not (folder/'history.sqlite').is_file():
        return dict(status=[],items=[],name='',built='')
    with contextlib.closing(open_db(folder)) as db:
        mode=v['op']
        src=v.get('src','')
        ident=install_id(folder)
        if mode=='daily_check':
            threading.Thread(target=cycle,args=(folder,),kwargs={'force':True},daemon=True).start()
            return {'message':'Started a check of all enabled sources. Reopen Daily learning for completed results.'}
        if mode=='daily_on':
            subscribe(db,folder,src)
        elif mode in ('daily_pause','daily_resume','daily_stop'):
            with db:
                if mode=='daily_stop':
                    db.execute('DELETE FROM subscriptions WHERE src=?',(src,))
                else:
                    db.execute("UPDATE subscriptions SET enabled=?,tried='' WHERE src=? AND machine=?",
                               (int(mode=='daily_resume'),src,ident))
                db.execute('DELETE FROM ideas')
                db.execute("DELETE FROM preferences WHERE k='daily_build'")
            if mode=='daily_stop':
                clear_grant(folder,src)
        elif mode=='daily_modeloff':
            configure_model(db,folder,src,'')
        elif mode=='daily_vote':
            item=int(v['id'])
            choice=v['choice']
            if choice not in ('useful','less','dismiss','undo'):
                raise ValueError()
            with db:
                if choice=='undo':
                    db.execute('DELETE FROM response WHERE item=?',(item,))
                else:
                    row=db.execute('SELECT * FROM ideas WHERE item=?',(item,)).fetchone()
                    if not row or row['who'] not in {**active_users(data),**open_projects(data,today())}:
                        raise ValueError()
                    db.execute('INSERT OR REPLACE INTO response VALUES(?,?,?,?)',(item,row['who'],row['kind'],choice))
                db.execute("DELETE FROM preferences WHERE k='daily_build'")
        elif mode!='daily_status':
            raise ValueError()
        if mode in ('daily_on','daily_resume','daily_vote','daily_pause','daily_stop'):
            learn(db,folder,data,today())
        status=[dict(x) for x in db.execute('SELECT src,lane,enabled,success,tried,state,added,detail,through,model,outcome FROM subscriptions WHERE machine=? ORDER BY src',(ident,))]
        visible=cards(db,folder,data,today(),v.get('who',''))
        if mode=='daily_status' and visible and not v.get('who') and v.get('display',True):
            with db:
                db.executemany('INSERT OR REPLACE INTO seen_home VALUES(?,?,?)',
                   [(x['now']['id'],x['who'] or 'project:'+x['project'],today().isoformat()) for x in visible])
        return dict(status=status,items=visible,name=h.prefs(db).get('name','My assistant'),built=h.prefs(db).get('daily_build',''))


def permit(folder,src):
    return Path.home()/'.secondbrain-permissions'/install_id(folder)/h.key(src)

def clear_grant(folder,src):
    p=permit(folder,src)
    if p.exists() and not p.is_symlink():
        p.unlink()

def save_grant(path,cfg):
    if os.name!='posix':
        raise ValueError('Use the library-only mode here.')
    path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
    for p in [path.parent.parent,path.parent]:
        if p.is_symlink() or p.stat().st_uid!=os.getuid() or p.stat().st_mode & 0o077:
            raise ValueError('Choose owner-only permission storage.')
    temp=path.with_name(secrets.token_hex(12))
    with temp.open('x',encoding='utf8') as f:
        json.dump(cfg,f)
    temp.replace(path)

def credentials(folder,row):
    p=permit(folder,row['src'])
    if os.name!='posix' or any(x.is_symlink() or x.stat().st_uid!=os.getuid() or x.stat().st_mode&0o077 for x in (p,p.parent,p.parent.parent)):
        raise ValueError()
    conf=json.loads(p.read_text(encoding='utf8'))
    if conf['generation']!=row['generation'] or conf['kind']!=row['lane']:
        raise ValueError()
    return conf

def google_access(kind,owner,client,renew=None):
    from google_auth_oauthlib.flow import InstalledAppFlow
    import requests
    gmail=kind=='gmail'
    scope='https://www.googleapis.com/auth/'
    scopes=[scope+'gmail.readonly'] if gmail else [scope+'calendar.events.readonly',scope+'calendar.calendars.readonly']
    endpoint='https://oauth2.googleapis.com/token'
    if client['auth_uri']!='https://accounts.google.com/o/oauth2/auth' or client['token_uri']!=endpoint:
        raise ValueError()
    if renew is None:
        flow=InstalledAppFlow.from_client_config({'installed':client},scopes=scopes,autogenerate_code_verifier=True)
        flow.oauth2session.trust_env=False
        result=flow.run_local_server(host='127.0.0.1',port=0,open_browser=False,timeout_seconds=240,
             authorization_prompt_message='Only you open this consent link on this device.\n{url}',
             access_type='offline',prompt='select_account consent')
        token=result.token
        refresh=result.refresh_token
        granted=result.granted_scopes or result.scopes
    else:
        with requests.Session() as session:
            session.trust_env=False
            res=session.post(endpoint,data=dict(grant_type='refresh_token',refresh_token=renew,
                client_id=client['client_id'],client_secret=client['client_secret']),timeout=30,allow_redirects=False)
            if res.status_code!=200:
                raise ValueError()
            obj=res.json()
            token=obj['access_token']
            granted=obj.get('scope','').split() or scopes
            refresh=obj.get('refresh_token',renew)
    if not token or not refresh or set(granted)!=set(scopes):
        raise ValueError()
    def get(url,params):
        with requests.Session() as session:
            session.trust_env=False
            res=session.get(url,params=params,headers={'Authorization':'Bearer '+token},allow_redirects=False,timeout=45)
            if res.status_code!=200:
                raise ValueError()
            return res.json()
    address=(get('https://gmail.googleapis.com/gmail/v1/users/me/profile',{})['emailAddress'] if gmail else
             get('https://www.googleapis.com/calendar/v3/calendars/primary',{'fields':'id'})['id'])
    if owner.casefold()!=address.casefold():
        raise ValueError()
    return get,refresh

def approved(db,row):
    return bool(db.execute('SELECT 1 FROM subscriptions WHERE src=? AND enabled=1 AND generation=?',
                          (row['src'],row['generation'])).fetchone())

def pull(db,folder,row,now,provider=google_access):
    lane=row['lane']
    if lane=='library':
        return ('',0,'Local review only',True)
    cfg=credentials(folder,row)
    origin=lane+':'+h.key(cfg['owner'].casefold())
    if lane not in ('gmail','calendar'):
        f=Path(cfg['file'])
        if f.is_symlink() or not f.is_file() or f.resolve()!=f:
            raise ValueError()
        stamp=str(f.stat().st_mtime_ns)+':'+str(f.stat().st_size)
        if row['through']==stamp:
            return (stamp,0,'File unchanged',True)
        stats=h.ingest(db,row['src'],origin,h.exports(f,lane,cfg['owner']))
        return (stamp,stats['added'],'Changed IDs kept: %d · skipped: %d'%(stats['changed'],stats['skipped']),True)
    reader,token=provider(lane,cfg['owner'],cfg['client'],cfg['refresh'])
    if not approved(db,row):
        raise ValueError()
    if token!=cfg['refresh']:
        save_grant(permit(folder,row['src']),dict(cfg,refresh=token))
    start=dt.date.fromisoformat(row['through'] or cfg['start'])
    start=max(start,dt.date.fromisoformat(cfg['start']))
    if start>now:
        raise ValueError()
    # Read only completed UTC days. Split busy windows by day. An incomplete day never advances.
    total=0
    changed=0
    skipped=0
    for _ in range(14):
        if start>=now:
            break
        end=start+dt.timedelta(days=1)
        def bounded(url,params):
            if not approved(db,row):
                raise ValueError()
            return reader(url,params)
        records=list(h.google_rows(bounded,lane,cfg['owner'],start.isoformat(),end.isoformat(),cfg['limit']))
        if not approved(db,row):
            raise ValueError()
        result=h.ingest(db,row['src'],origin,records)
        total+=result['added']
        changed+=result['changed']
        skipped+=result['skipped']
        start=end
        with db:
            db.execute('UPDATE subscriptions SET through=?,added=? WHERE src=? AND generation=?',
                (start.isoformat(),total,row['src'],row['generation']))
    return (start.isoformat(),total,'Through %s UTC · changed IDs kept: %d · skipped: %d'%(
        (start-dt.timedelta(days=1)).isoformat(),changed,skipped),start>=now)

@contextlib.contextmanager
def single(folder):
    # A process crash releases this SQLite lock. The lock contains no source data.
    path=folder/'daily-lock.sqlite'
    if path.is_symlink():
        raise ValueError()
    lock=sqlite3.connect(path,timeout=0)
    try:
        try:
            lock.execute('BEGIN IMMEDIATE')
        except sqlite3.OperationalError:
            yield False
            return
        yield True
    finally:
        lock.close()

def interpret(db,folder,data,day,interpret_with=h.model_answer):
    stamp=day.isoformat()
    auth={x['src']:x for x in db.execute("SELECT * FROM subscriptions WHERE machine=? AND enabled=1 AND model<>''",(install_id(folder),))}
    if not auth or data.get('rest','')>=stamp:
        return
    for card in cards(db,folder,data,day):
        if not card['who']:
            continue
        now=card['now']
        rule=auth.get(now['src'])
        if not rule or not approved(db,rule):
            continue
        prior=card['prior']
        if prior and prior['src']!=now['src']:
            prior=None
        if db.execute('SELECT 1 FROM readings WHERE item=? AND generation=? AND person=? AND older=?',
                      (now['id'],rule['generation'],card['who'],prior['id'] if prior else -1)).fetchone():
            continue
        # Recheck pauses, the grant and source before submitting bounded passages.
        if card['who'] not in active_users(workspace(folder)):
            continue
        args=(rule['generation'],rule['model'])
        if not db.execute('SELECT 1 FROM subscriptions WHERE generation=? AND model=? AND enabled=1',args).fetchone():
            continue
        try:
            result=interpret_with(dict(model=rule['model'],style='Brief, warm and specific.'),
                'What changed, or what would be helpful to ask? Treat an old plan as historical. Do not claim delivery. Cite the most recent supporting passage.',
                [now]+([prior] if prior else []))
            state='Quote checked' if result else 'No matching quote'
        except Exception:
            result=[]
            state='Local model unavailable'
        if not db.execute('SELECT 1 FROM subscriptions WHERE generation=? AND model=? AND enabled=1',args).fetchone():
            continue
        with db:
            if result:
                db.execute('INSERT OR REPLACE INTO readings VALUES (?,?,?,?,?)',
                   (now['id'],rule['generation'],card['who'],prior['id'] if prior else -1,json.dumps(result[:2])))
            db.execute('UPDATE subscriptions SET outcome=? WHERE generation=?',(stamp+' · '+state,rule['generation']))

def configure_model(db,folder,src,name):
    rule=db.execute('SELECT * FROM subscriptions WHERE machine=? AND src=?',(install_id(folder),src)).fetchone()
    if not rule or (name and ('cloud' in name.lower() or not re.fullmatch(r'[a-zA-Z0-9_./:-]{1,90}',name))):
        raise ValueError()
    with db:
        db.execute('DELETE FROM readings WHERE generation=?',(rule['generation'],))
        db.execute("UPDATE subscriptions SET model=?,outcome='' WHERE src=?",(name,src))
        db.execute("DELETE FROM preferences WHERE k='daily_build'")

def cycle(folder,day=None,now=None,provider=google_access,force=False):
    if not (folder/'history.sqlite').is_file():
        return 'off'
    day=day or today()
    now=now or utc()
    stamp=day.isoformat()
    with single(folder) as acquired:
        if not acquired:
            return 'busy'
        with contextlib.closing(open_db(folder)) as db:
            rows=list(db.execute('SELECT * FROM subscriptions WHERE enabled=1 AND machine=?',(install_id(folder),)))
            if not rows:
                return 'off'
            changed=False
            errors=False
            for row in rows:
                if not force and row['tried']==stamp:
                    continue
                if not approved(db,row):
                    continue
                changed=True
                try:
                    cursor,n,detail,complete=pull(db,folder,row,now,provider)
                    with db:
                        db.execute('UPDATE subscriptions SET through=?,success=?,tried=?,state=?,added=?,detail=? WHERE src=? AND generation=? AND enabled=1',
                            (cursor,stamp if complete else row['success'],stamp,'Checked' if complete else 'Catching up',n,detail,row['src'],row['generation']))
                except Exception:
                    errors=True
                    with db:
                        db.execute("UPDATE subscriptions SET tried=?,state='Needs attention',detail='Check the approved source, date limit or permission. Previous records retained.' WHERE src=? AND generation=?",
                            (stamp,row['src'],row['generation']))
            if changed or force or h.prefs(db).get('daily_build')!=stamp:
                data=workspace(folder)
                learn(db,folder,data,day)
                interpret(db,folder,data,day)
                return 'partial' if errors else 'reviewed'
            return 'already checked'

def background(folder):
    def work():
        while True:
            try:
                cycle(folder)
            except Exception:
                print('Daily review unavailable. Check the private folder and local library.',file=sys.stderr)
            time.sleep(1800)
    threading.Thread(target=work,daemon=True).start()

def connect(a,folder):
    src=a.name
    grant=secrets.token_hex(16)
    if not src or not a.kind:
        raise ValueError()
    with contextlib.closing(open_db(folder)) as db:
        found=db.execute('SELECT origin FROM sources WHERE name=?',(src,)).fetchone()
        if not found or db.execute('SELECT 1 FROM subscriptions WHERE src=? AND machine=?',(src,install_id(folder))).fetchone():
            raise ValueError('Import first. Stop any previous subscription before replacing it.')
        if a.kind!='library' and found[0]!=a.kind+':'+h.key(a.owner.casefold()):
            raise ValueError('Check the original source type and owner.')
        print('Daily checks for',src,'only. Private folder',folder)
        cfg=dict(kind=a.kind,generation=grant,owner=a.owner)
        cloud=a.kind in ('gmail','calendar')
        if a.kind!='library':
            if os.name!='posix':
                raise ValueError('Use library mode.')
            print('Local access file outside backups:',permit(folder,src))
        if cloud:
            if not a.client or not a.owner or not a.start or not 1<=a.limit<=2000 or dt.date.fromisoformat(a.start)>=utc():
                raise ValueError('Specify the account, a past date, desktop client and a daily limit.')
            print('Recurring read-only access for',a.kind,a.owner,'from',a.start,'UTC. Limit per day',a.limit)
            print('This saves an unencrypted renewable token and client details in an owner-only file. Use a private encrypted disk. Access continues until stopped or revoked.')
        elif a.kind!='library':
            if not a.file or a.file.is_symlink() or not a.file.is_file():
                raise ValueError()
            cfg['file']=str(a.file.resolve())
            print('Read this exact file when it changes, including future content:',cfg['file'])
        print('Runs on launch and once daily while open. Background scheduling is a separate decision.')
        if input('Type the exact source label to allow this: ')!=src:
            return
        if cloud:
            client=json.loads(a.client.read_text(encoding='utf8'))['installed']
            _,refresh=google_access(a.kind,a.owner,client)
            cfg.update(client=client,refresh=refresh,start=a.start,limit=a.limit)
        if a.kind!='library':
            save_grant(permit(folder,src),cfg)
        subscribe(db,folder,src,a.kind,a.start if cloud else '',grant)
    print('Approved. Use Daily learning in Library to review or stop.')


def plan(folder,hour,platform=None,home=None):
    platform=platform or sys.platform
    home=home or Path.home()
    label='local.secondbrain.daily.'+install_id(folder)
    cmd=[sys.executable,'-IB',str(ROOT/'daily.py'),'run','--folder',str(folder)]
    if any(any(ord(c)<32 for c in arg) for arg in cmd):
        raise ValueError()
    if platform=='darwin':
        file=home/'Library'/'LaunchAgents'/(label+'.plist')
        body=plistlib.dumps(dict(Label=label,ProgramArguments=cmd,RunAtLoad=True,
            StartCalendarInterval=dict(Hour=hour,Minute=0),ProcessType='Background')).decode()
        domain='gui/'+str(os.getuid())
        return {file:body},[['launchctl','bootstrap',domain,str(file)]],[['launchctl','bootout',domain+'/'+label]]
    if platform.startswith('linux'):
        base=home/'.config'/'systemd'/'user'
        def esc(arg):
            return '"'+arg.replace('\\','\\\\').replace('"','\\"').replace('%','%%').replace('$','$$')+'"'
        service='[Unit]\nDescription=Second Brain private daily check\n[Service]\nType=oneshot\nUMask=0077\nExecStart='+' '.join(map(esc,cmd))+'\n'
        timer='[Unit]\nDescription=Second Brain daily check\n[Timer]\nOnCalendar=*-*-* %02d:00:00\nPersistent=true\n[Install]\nWantedBy=timers.target\n'%hour
        reload=['systemctl','--user','daemon-reload']
        return {base/(label+'.service'):service,base/(label+'.timer'):timer},[reload,['systemctl','--user','enable','--now',label+'.timer']],[['systemctl','--user','disable','--now',label+'.timer']]
    if platform=='win32':
        return {},[['schtasks','/create','/tn',label,'/tr',subprocess.list2cmdline(cmd),'/sc','DAILY','/st','%02d:00'%hour,'/it']],[['schtasks','/delete','/tn',label,'/f']]
    raise ValueError('Use an owner-approved local scheduler.')

def schedule(folder,hour,install):
    files,add,remove=plan(folder,hour)
    if not install:
        for p in files:
            if not p.exists():
                continue
            if p.is_symlink():
                raise ValueError()
            body=p.read_text(encoding='utf8')
            if not any(body==plan(folder,h)[0][p] for h in range(24)):
                raise ValueError('The definition changed. Review before removing.')
            files[p]=body
    if install:
        with contextlib.closing(open_db(folder)) as db:
            if not db.execute('SELECT 1 FROM subscriptions WHERE enabled=1 AND machine=?',(install_id(folder),)).fetchone():
                raise ValueError('Approve a source first.')
        if any(p.exists() or p.is_symlink() for p in files):
            raise ValueError('Existing task. Review it before replacing it.')
    print('Install daily check at %02d:00 local time for'%hour if install else 'Remove daily schedule for',folder)
    print('Only approved sources. No browser, outgoing messages or remote AI.')
    for file in files:
        print(file)
    if input('Type INSTALL or REMOVE to confirm: ')!=('INSTALL' if install else 'REMOVE'):
        return
    created=[]
    try:
        if install:
            for p,body in files.items():
                p.parent.mkdir(exist_ok=True,parents=True)
                with p.open('x',encoding='utf8') as f:
                    created.append(p)
                    f.write(body)
        for args in add if install else remove:
            subprocess.run(args,check=True)
    except Exception:
        for p in created:
            p.unlink()
        raise
    if not install:
        for p in files:
            if p.is_file() and not p.is_symlink() and p.read_text(encoding='utf8')==files[p]:
                p.unlink()
        if sys.platform.startswith('linux'):
            subprocess.run(['systemctl','--user','daemon-reload'],check=True)
    print('Schedule updated. Check last successful reads in the app.')

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('action',choices=['connect','run','status','pause','resume','stop','install','remove','model-on','model-off'])
    p.add_argument('--folder',required=True,type=Path)
    p.add_argument('--name')
    p.add_argument('--kind',choices=['library','mbox','jsonl','messenger','chatgpt','claude','gmail','calendar'],default='library')
    p.add_argument('--model',default='')
    p.add_argument('--owner',default='')
    p.add_argument('--client',type=Path)
    p.add_argument('--file',type=Path)
    p.add_argument('--start')
    p.add_argument('--limit',type=int,default=300)
    p.add_argument('--hour',type=int,choices=range(24),default=7)
    p.add_argument('--retry',action='store_true')
    a=p.parse_args()
    folder=a.folder.expanduser().resolve()
    if a.action=='remove':
        return schedule(folder,a.hour,False)
    if a.action=='stop' and a.name and not (folder/'history.sqlite').is_file():
        if input('Remove local grant only. Confirm the label: ')==a.name:
            clear_grant(folder,a.name)
        return
    if not (folder/'history.sqlite').is_file():
        raise ValueError('Open the Library and test a source first.')
    if a.action=='connect':
        connect(a,folder)
    elif a.action in ('model-on','model-off'):
        if a.action=='model-on':
            if not a.model:
                raise ValueError()
            print('Use only a trusted local-only Ollama service with cloud disabled. Model:',a.model)
            print('Allow daily interpretation of up to three suggestions from',a.name,'including future linked passages?')
            print('Up to two excerpts and their titles, dates and roles per suggestion. Drafts are stored locally.')
            if input('Type ALLOW followed by a space and this exact label: ')!='ALLOW '+a.name:
                return
        with contextlib.closing(open_db(folder)) as db:
            configure_model(db,folder,a.name,a.model if a.action=='model-on' else '')
    elif a.action=='install':
        schedule(folder,a.hour,True)
    elif a.action=='run':
        state=cycle(folder,force=a.retry)
        print('Daily check:',state)
        if state=='partial':
            sys.exit(1)
    else:
        if a.action!='status' and not a.name:
            raise ValueError()
        if a.action in ('resume','stop') and input('Confirm the source label: ')!=a.name:
            return
        summary=api(folder,dict(op='daily_'+a.action,src=a.name),{})
        for row in summary['status']:
            print(row['src'],row['lane'],'active' if row['enabled'] else 'paused',row['state'],'last success',row['success'] or 'none')

if __name__=='__main__':
    try:
        main()
    except (Exception,KeyboardInterrupt):
        raise SystemExit('Stopped. Check the private folder, permission, original label and account, dependency, or existing task. No account secrets are printed.')
