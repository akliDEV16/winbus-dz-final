"""Tests réels : e-mails reçus (serveur SMTP local) et scan du QR dynamique affiché dans un vrai navigateur.
Lancer le serveur avec SMTP_HOST=127.0.0.1 SMTP_PORT=2525 SMTP_USER=test SMTP_PASS=test DEMO_SHOW_CODE=false."""
import requests, time, re, sqlite3, subprocess, email, datetime
from email import policy
from aiosmtpd.controller import Controller
from aiosmtpd.smtp import AuthResult
from playwright.sync_api import sync_playwright

B="http://localhost:3200"; H={"Origin":B,"Content-Type":"application/json"}; R=[]
def check(n,c,i=""): R.append(bool(c)); print("PASS" if c else "FAIL", n, "" if c else i)
INBOX=[]
class Handler:
    async def handle_DATA(self, server, session, envelope):
        msg=email.message_from_bytes(envelope.content, policy=policy.default)
        body=msg.get_body(preferencelist=("html","plain")).get_content()
        INBOX.append({"to":envelope.rcpt_tos,"subject":str(msg["subject"]),"from":str(msg["from"]),"body":body}); return "250 OK"
ctl=Controller(Handler(), hostname="127.0.0.1", port=2525, authenticator=lambda *a: AuthResult(success=True), auth_require_tls=False); ctl.start()
def mails(to): return [m for m in INBOX if to in m["to"]]
def wait_mail(to, n=1, timeout=8):
    t0=time.time()
    while time.time()-t0<timeout:
        if len(mails(to))>=n: return mails(to)
        time.sleep(0.3)
    return mails(to)
class Sess(requests.Session):
    def request(self,*a,**k):
        r=super().request(*a,**k)
        for c in self.cookies: c.secure=False
        return r
def S(): s=Sess(); s.headers.update(H); return s
db=sqlite3.connect("data/winbus.db",isolation_level=None,timeout=10)
ts=str(int(time.time())); E=f"voyageur{ts}@exemple.dz"

# 1. Inscription : le code arrive par e-mail (il n'est plus affiché à l'écran)
p=S(); r=p.post(B+"/api/auth/inscription",json={"name":"Yanis Test","email":E,"password":"Test2026!x","confirm":"Test2026!x","locale":"fr","consent":True}).json()
check("1 inscription : code NON affiché à l'écran", "demoCode" not in r or not r.get("demoCode"), r)
m=wait_mail(E); check("1b code reçu par e-mail", len(m)==1, INBOX)
code=re.search(r"\b(\d{6})\b", m[0]["body"]).group(1) if m else ""
check("1c expéditeur « WinBus DZ »", m and "WinBus DZ" in m[0]["from"] and "QATRA" not in m[0]["body"], m and m[0]["from"])
v=p.post(B+"/api/auth/verification",json={"email":E,"code":code}).json(); check("1d compte activé avec le code de l'e-mail", v.get("next")=="space", v)

# 2. Admin : code de double authentification par e-mail
a=S(); r=a.post(B+"/api/auth/admin",json={"email":"admin@winbus.dz","password":"WinBus-Admin-2026!"}).json()
m=wait_mail("admin@winbus.dz"); acode=re.search(r"\b(\d{6})\b", m[-1]["body"]).group(1) if m else ""
check("2 code admin (2FA) reçu par e-mail", bool(acode) and not r.get("demoCode"), r)
check("2b connexion admin avec ce code", a.post(B+"/api/auth/admin-verification",json={"email":"admin@winbus.dz","code":acode}).json().get("done"))

# 3. Réservation Tizi Ouzou → Alger (ligne du chauffeur démo) dans 1 h, puis scan du QR affiché dans un vrai navigateur
rt=db.execute("select id from routes where code='TO-ALG'").fetchone()[0]
geo=requests.get(B+"/api/geo").json(); C={c["name"]:c["id"] for c in geo["communes"]}
tom=(datetime.datetime.now(datetime.UTC)+datetime.timedelta(days=1)).strftime("%Y-%m-%d")
o=requests.get(B+"/api/trajets",params={"from":C["Tizi Ouzou"],"to":C["Alger-Centre"],"date":tom,"seats":1}).json()["offers"][0]
res=p.post(B+"/api/reservations",json={"routeId":o["routeId"],"direction":o["direction"],"departAt":o["departAt"],"seats":1}).json()
check("3 réservation", "reservationId" in res, res)
drv=S(); drv.post(B+"/api/auth/connexion",json={"email":"chauffeur@winbus.dz","password":"Demo2026!"})
with sync_playwright() as pw:
    br=pw.chromium.launch(); ctx=br.new_context(locale="fr-FR", viewport={"width":390,"height":844})
    ctx.add_cookies([{"name":c.name,"value":c.value,"url":B} for c in p.cookies])
    pg=ctx.new_page(); errs=[]; pg.on("pageerror",lambda e: errs.append(str(e)))
    pg.goto(B+f"/espace/reservations/{res['reservationId']}", wait_until="networkidle")
    pg.wait_for_selector("img[data-qr-live]", timeout=15000)
    src1=pg.get_attribute("img[data-qr-live]","src")
    pg.screenshot(path="/tmp/ticket_qr.png")
    qr1=subprocess.run(["node","tests/decode.cjs"],input=src1,capture_output=True,text=True).stdout
    check("4 le téléphone affiche un QR dynamique lisible", qr1.startswith("WB2.T-"), qr1)
    clock=pg.inner_text("p.font-mono"); check("4b horloge vivante sous le QR", re.match(r"\d\d:\d\d:\d\d", clock), clock)
    # Le chauffeur scanne CE QR (celui dessiné par le navigateur) : le serveur l'accepte
    v1=drv.post(B+"/api/chauffeur/billet/verifier",json={"payload":qr1}).json()
    check("5 scan du QR affiché : billet valide (nom du voyageur)", v1.get("result")=="valid" and v1["details"]["passenger"]=="Yanis Test", v1)
    v2=drv.post(B+"/api/chauffeur/billet/valider",json={"payload":qr1}).json(); check("5b validation : embarquement autorisé", v2.get("result")=="validated", v2)
    v3=drv.post(B+"/api/chauffeur/billet/valider",json={"payload":qr1}).json(); check("5c même QR rescanné : déjà utilisé", v3.get("result")=="already_used", v3)
    # Le QR change tout seul toutes les 30 s
    pg.wait_for_function("s => document.querySelector('img[data-qr-live]').src !== s", arg=src1, timeout=35000)
    qr2=subprocess.run(["node","tests/decode.cjs"],input=pg.get_attribute("img[data-qr-live]","src"),capture_output=True,text=True).stdout
    check("6 le QR a changé après 30 s (même billet, nouveau code)", qr2!=qr1 and qr2.split(".")[1]==qr1.split(".")[1], (qr1,qr2))
    check("6b aucune erreur dans la page", not errs, errs)
    br.close()

# 7. Panne : le voyageur concerné reçoit l'alerte par e-mail
now=int(time.time()*1000)
db.execute("insert into trips(route_id,direction,depart_at,seats) values(?,0,?,45)",(rt,now+3600000))
tid=db.execute("select id from trips where route_id=? and depart_at=?",(rt,now+3600000)).fetchone()[0]
uid=db.execute("select id from users where email=?",(E,)).fetchone()[0]
db.execute("insert into reservations(code,user_id,trip_id,seats,status,created_at) values(?,?,?,1,'confirmed',?)",("WB-PN"+ts[-4:],uid,tid,now))
before=len(mails(E)); pn=drv.post(B+"/api/chauffeur/panne",json={}); check("7 chauffeur signale une panne", pn.ok, pn.text)
m=wait_mail(E, before+1); check("7b voyageur prévenu de la panne par e-mail", len(m)>before and any("anne" in x["subject"] or "anne" in x["body"] for x in m[before:]), [x["subject"] for x in m])

# 8. Annulation : la personne en liste d'attente reçoit « place libérée » par e-mail
E2=f"attente{ts}@exemple.dz"; q=S(); r=q.post(B+"/api/auth/inscription",json={"name":"Lina Test","email":E2,"password":"Test2026!x","confirm":"Test2026!x","locale":"fr","consent":True}).json()
c2=re.search(r"\b(\d{6})\b", wait_mail(E2)[0]["body"]).group(1); q.post(B+"/api/auth/verification",json={"email":E2,"code":c2})
o2=requests.get(B+"/api/trajets",params={"from":C["Tizi Ouzou"],"to":C["Azazga"],"date":tom,"seats":1}).json()["offers"][-1]
r2=p.post(B+"/api/reservations",json={"routeId":o2["routeId"],"direction":o2["direction"],"departAt":o2["departAt"],"seats":1}).json()
db.execute("update trips set seats=1 where route_id=? and direction=? and depart_at=?",(o2["routeId"],o2["direction"],o2["departAt"]))
check("8 liste d'attente", q.post(B+"/api/attente",json={"routeId":o2["routeId"],"direction":o2["direction"],"departAt":o2["departAt"],"seats":1}).ok)
n=len(mails(E2)); p.post(B+f"/api/reservations/{r2['reservationId']}/annuler")
m=wait_mail(E2, n+1); check("8b « une place s'est libérée » reçu par e-mail", len(m)>n and any("libér" in x["subject"]+x["body"] for x in m[n:]), [x["subject"] for x in m])
ctl.stop()
print(f"\n{sum(R)}/{len(R)} tests OK")
