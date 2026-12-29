# Atualiza live.json do app "Rio Taquari em Lajeado": nível medido nos postos (ANA), chuva prevista (MET Norway),
# cenários de vazão (GloFAS, via Open-Meteo) e, se pedido, os últimos quadros do radar (RainViewer).
# Uso: python3 atualiza_taquari.py SAIDA.json [--sem-radar]
#   --sem-radar: não grava os quadros do radar (o site busca o radar direto no navegador; o arquivo fica bem menor)
import json,urllib.request,datetime as dt,re,sys,os
SEM_RADAR='--sem-radar' in sys.argv
BR=dt.timezone(dt.timedelta(hours=-3));now=dt.datetime.now(BR)
UA={'User-Agent':'TaquariSim/1.0 github.com/Colossi98/taquari (app educacional)'}
get=lambda u:json.load(urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60))
def fetch(code,days=12):
    hoje=now.date()
    d1=(hoje-dt.timedelta(days=days)).strftime('%d/%m/%Y');d2=(hoje+dt.timedelta(days=1)).strftime('%d/%m/%Y')
    x=urllib.request.urlopen(f"https://telemetriaws1.ana.gov.br/ServiceANA.asmx/DadosHidrometeorologicos?codEstacao={code}&dataInicio={d1}&dataFim={d2}",timeout=60).read()
    rows=[]
    for m in re.finditer(rb'<DadosHidrometereologicos[^>]*>(.*?)</DadosHidrometereologicos>',x,re.S):
        b=m.group(1).decode('utf-8','replace');g=lambda k:(re.search(f'<{k}>(.*?)</{k}>',b,re.S) or [None,None])[1]
        rows.append((g('DataHora'),g('Nivel'),g('Chuva')))
    return rows
STA=[('86160000','Passo Tainhas','Rio Tainhas (Alto Antas)',0,None),('86298000','RS-122','Rio das Antas',0,None),('86472000','Linha José Júlio','Rio das Antas',2,None),
 ('86500000','Passo Carreiro','Rio Carreiro',3,650),('86560000','Linha Colombo','Rio Guaporé',4,1240),('86472600','Santa Tereza','Rio Taquari',5,1500),
 ('86510000','Muçum','Rio Taquari',5,1800),('86720000','Encantado','Rio Taquari',5,1200),('86879300','Lajeado','Rio Taquari',7,1900)]
obs=[]
for code,name,river,u,flood in STA:
    r=None
    for tent in range(2):
        try: r=fetch(code);break
        except Exception as e: print('falhou',name,e)
    if r is None: continue
    pts=[]
    for d,n,c in r:
        if not d: continue
        t=dt.datetime.strptime(d.strip(),'%Y-%m-%d %H:%M:%S').replace(tzinfo=BR)
        pts.append((t,float(n) if n and n.strip() else None,float(c) if c and c.strip() else None))
    pts.sort();lv=[(t,n) for t,n,c in pts if n is not None]
    if not lv: continue
    last_t,last=lv[-1]
    rr=lambda h: round(sum(c for t,n,c in pts if c is not None and 0<=c<80 and t>now-dt.timedelta(hours=h)),1)
    prev=[n for t,n in lv if t<=last_t-dt.timedelta(hours=3)]
    obs.append(dict(code=code,name=name,river=river,u=u,flood=flood/100 if flood else None,last=round(last/100,2),last_t=last_t.strftime('%Y-%m-%dT%H:%M'),
        trend=round((last-prev[-1])/3,1) if prev else 0,r24=rr(24),r72=rr(72),r7=rr(168),r14=rr(288),
        series=[[t.strftime('%Y-%m-%dT%H:%M'),round(n/100,2)] for t,n in lv if t.minute==0]))
    print(name,last/100,'m',last_t)
laj=[o for o in obs if o['code']=='86879300']
if not laj: sys.exit('ERRO: sem medição de Lajeado; nada foi salvo')
if now-dt.datetime.strptime(laj[0]['last_t'],'%Y-%m-%dT%H:%M').replace(tzinfo=BR)>dt.timedelta(hours=48): sys.exit('ERRO: a última medição de Lajeado tem mais de 2 dias; nada foi salvo')
PTS=[(-28.75,-50.60),(-28.55,-51.45),(-29.05,-51.45),(-28.70,-51.85),(-28.85,-52.10),(-29.10,-51.95),(-29.10,-52.25),(-29.40,-51.92)]
start=now.replace(minute=0,second=0,microsecond=0);H=240;rain=[];end=start
for la,lo in PTS:
    d=get(f"https://api.met.no/weatherapi/locationforecast/2.0/complete?lat={la}&lon={lo}");a=[0.0]*H
    for ts in d['properties']['timeseries']:
        t=dt.datetime.fromisoformat(ts['time'].replace('Z','+00:00')).astimezone(BR);dd=ts['data']
        if 'next_1_hours' in dd: span,p=1,dd['next_1_hours']['details'].get('precipitation_amount',0)
        elif 'next_6_hours' in dd: span,p=6,dd['next_6_hours']['details'].get('precipitation_amount',0)
        else: continue
        for k in range(span):
            i=int((t-start).total_seconds()//3600)+k
            if 0<=i<H: a[i]=max(a[i],p/span) if span==1 else (a[i] or p/span)
    end=dt.datetime.fromisoformat(d['properties']['timeseries'][-1]['time'].replace('Z','+00:00')).astimezone(BR)
    rain.append([round(v,2) for v in a])

# --- radar (RainViewer, quadros de 10 min das últimas 2 h) e grade de previsão de chuva (MET Norway)
import base64
rad=None
if not SEM_RADAR:
    try:
        rv=get('https://api.rainviewer.com/public/weather-maps.json');host=rv['host'];fr=[]
        for f in rv['radar']['past'][-13:]:
            ims=[]
            for x in (22,23):
                b=urllib.request.urlopen(urllib.request.Request(f"{host}{f['path']}/256/6/{x}/37/2/1_0.png",headers=UA),timeout=40).read()
                ims.append(base64.b64encode(b).decode())
            fr.append([f['time'],ims])
        rad=dict(z=6,x=[22,23],y=37,frames=fr,src='RainViewer (radares)')
        print('radar',len(fr),'quadros')
    except Exception as e: print('radar falhou',e)
fg=None
try:
    LO=[-52.6+i*0.52 for i in range(6)];LA=[-28.2-j*0.34 for j in range(5)];G=[]
    for la in LA:
        for lo in LO:
            d=get(f"https://api.met.no/weatherapi/locationforecast/2.0/compact?lat={la:.2f}&lon={lo:.2f}");a=[0.0]*48
            for ts in d['properties']['timeseries']:
                t=dt.datetime.fromisoformat(ts['time'].replace('Z','+00:00')).astimezone(BR);i=int((t-start).total_seconds()//3600)
                n1=ts['data'].get('next_1_hours')
                if n1 and 0<=i<48: a[i]=round(n1['details'].get('precipitation_amount',0),1)
            G.append(a)
    fg=dict(lons=LO,lats=LA,h=G)
    print('grade previsao',len(G))
except Exception as e: print('grade falhou',e)
fl=get("https://flood-api.open-meteo.com/v1/flood?latitude=-29.474&longitude=-51.951&daily=river_discharge&forecast_days=45&ensemble=true")['daily']
out=dict(updated=now.strftime('%Y-%m-%dT%H:%M'),start=start.strftime('%Y-%m-%dT%H:%M'),obs=obs,
 rain=dict(h=rain,horizon=min(H,int((end-start).total_seconds()//3600)+6),src='MET Norway (api.met.no)'),
 members={'time':fl['time'],'q':[[None if v is None else round(v) for v in fl[k]] for k in fl if k.startswith('river_discharge_member')]},
 rad=rad,fg=fg,clima=dict(txt='O El Niño segue muito forte: 79% de chance de manter essa força de dezembro a fevereiro. Para o trimestre, o INMET indica chuva dentro ou acima da média em áreas do Sul.',src='INMET / Painel El Niño, boletim de 1º/12/2026'))
os.makedirs(os.path.dirname(os.path.abspath(sys.argv[1])),exist_ok=True)
json.dump(out,open(sys.argv[1],'w'),ensure_ascii=False,separators=(',',':'))
print('OK',out['updated'])
