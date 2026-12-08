import requests, time, datetime, re, sys
B="http://localhost:3200"; H={"Origin":B,"Content-Type":"application/json"}
R=[]
def check(name,cond,info=""):
    R.append((name,bool(cond))); print(("PASS" if cond else "FAIL"),name,info if not cond else "")
class Sess(requests.Session):
    def request(self,*a,**k):
        r=super().request(*a,**k)
        for c in self.cookies: c.secure=False
        return r
def S(): s=Sess(); s.headers.update(H); return s
def signup(email,driver=False):
    s=S(); r=s.post(B+"/api/auth/inscription",json={"name":"Test "+email.split("@")[0],"email":email,"password":"Test2026!x","confirm":"Test2026!x","wantsDriver":driver,"locale":"fr","consent":True}).json()
    v=s.post(B+"/api/auth/verification",json={"email":email,"code":r.get("demoCode")}).json(); return s,r,v
def login(email,pw):
    s=S(); r=s.post(B+"/api/auth/connexion",json={"email":email,"password":pw}); return s,r.json()
ts=str(int(time.time()))
# 1. Inscription passager -> accès direct
p,r,v=signup(f"pass{ts}@test.dz"); check("1 inscription passager sans validation admin", v.get("next")=="space", (r,v))
check("1b session passager active", p.get(B+"/api/auth/moi").json().get("user",{}).get("status")=="active")
# 2. Inscription chauffeur -> en attente
d,r,v=signup(f"drv{ts}@test.dz",True); check("2 inscription chauffeur en attente", v.get("next")=="pending", v)
dl=login(f"drv{ts}@test.dz","Test2026!x")[1]; check("2b chauffeur non validé ne peut pas accéder", dl.get("next")=="pending", dl)
# admin 2FA
a=S(); r=a.post(B+"/api/auth/admin",json={"email":"admin@winbus.dz","password":"WinBus-Admin-2026!"}).json()
v=a.post(B+"/api/auth/admin-verification",json={"email":"admin@winbus.dz","code":r.get("demoCode")}).json(); check("admin 2FA", v.get("done"), (r,v))
geo=requests.get(B+"/api/geo").json(); C={c["name"]:c["id"] for c in geo["communes"]}
check("58 wilayas", len(geo["wilayas"])==58, len(geo["wilayas"]))
check("67 communes Tizi Ouzou", len([c for c in geo["communes"] if c["wilayaId"]==15])==67)
users=a.get(B+"/api/admin/utilisateurs").json() if False else None
import json
# trouver id chauffeur via api moi de sa session après validation : on lit la liste admin (page) -> via sqlite
import sqlite3; db=sqlite3.connect("data/winbus.db",isolation_level=None,timeout=10)
did=db.execute("select id from users where email=?",(f"drv{ts}@test.dz",)).fetchone()[0]
routes={code:i for i,code in db.execute("select id,code from routes")}
r=a.post(B+f"/api/admin/utilisateurs/{did}",json={"action":"accept_driver","routeId":routes["TO-AZG"]}); check("3 admin accepte chauffeur + ligne", r.ok, r.text)
r=a.post(B+f"/api/admin/utilisateurs/{did}",json={"action":"assign","routeId":routes["TO-ALG"]}); check("3b changement de ligne", r.ok, r.text)
n=db.execute("select count(*) from driver_assignments where driver_id=? and active=1",(did,)).fetchone()[0]; check("4 une seule affectation active", n==1, n)
try:
    db.execute("insert into driver_assignments(driver_id,route_id,assigned_by,active,assigned_at) values(?,?,1,1,0)",(did,routes["TO-BJA"])); db.commit(); check("4b contrainte SQL 1 affectation", False)
except Exception as e: check("4b contrainte SQL 1 affectation", "UNIQUE" in str(e), str(e))
# 5. Recherche locale & interwilaya
tom=(datetime.datetime.now(datetime.UTC).replace(tzinfo=None)+datetime.timedelta(hours=1)+datetime.timedelta(days=1)).strftime("%Y-%m-%d")
loc=requests.get(B+"/api/trajets",params={"from":C["Tizi Ouzou"],"to":C["Azazga"],"date":tom,"seats":1}).json()
check("5 recherche locale Tizi Ouzou→Azazga", len(loc.get("offers",[]))>0 and loc["offers"][0]["kind"]=="local", str(loc)[:200])
alg=[c for c in geo["communes"] if c["name"]=="Alger-Centre"][0]["id"]
inter=requests.get(B+"/api/trajets",params={"from":C["Tizi Ouzou"],"to":alg,"date":tom,"seats":2}).json()
check("5b recherche interwilaya Tizi Ouzou→Alger", len(inter.get("offers",[]))>0 and inter["offers"][0]["kind"]=="interwilaya", str(inter)[:200])
back=requests.get(B+"/api/trajets",params={"from":alg,"to":C["Tizi Ouzou"],"date":tom,"seats":1}).json()
check("5c sens retour Alger→Tizi Ouzou", len(back.get("offers",[]))>0 and back["offers"][0]["direction"]==1)
# 6. Réservation
o=inter["offers"][0]
r=p.post(B+"/api/reservations",json={"routeId":o["routeId"],"direction":o["direction"],"departAt":o["departAt"],"seats":2}); check("6 réservation", r.ok, r.text); res=r.json()
r2=p.post(B+"/api/reservations",json={"routeId":o["routeId"],"direction":o["direction"],"departAt":o["departAt"]+60000,"seats":1}); check("6b horaire inventé refusé", r2.status_code==409, r2.text)
r3=p.post(B+"/api/reservations",json={"routeId":o["routeId"],"direction":o["direction"],"departAt":o["departAt"],"seats":99}); check("6c places > capacité refusé", r3.status_code in (400,409), r3.text)
mine=p.get(B+"/api/reservations").json()["reservations"]; check("6d historique réservations", res["code"] in str(mine))
# 7. QR
page=p.get(B+f"/espace/reservations/{res['reservationId']}").text
check("7 page billet avec QR dynamique", "QR dynamique" in page and res["code"] in page)
code=db.execute("select t.code from tickets t where t.reservation_id=?",(res["reservationId"],)).fetchone()[0]
sys.path.insert(0,"."); import hmac,hashlib,base64
import hmac,hashlib,base64
SECRET=b"winbus-dev-secret-a-changer"   # clé par défaut du serveur de test (SESSION_SECRET non défini)
def b64u(b): return base64.urlsafe_b64encode(b).decode().rstrip("=")
def wb2(code, at=None):
    """Même calcul que le téléphone : QR dynamique valable 30 s"""
    step=int((at if at is not None else time.time()*1000)//30000)
    k=hmac.new(SECRET,("rot:"+code).encode(),hashlib.sha256).digest()
    return f"WB2.{code}.{step}."+b64u(hmac.new(k,f"{code}.{step}".encode(),hashlib.sha256).digest())[:22]
def code_of(rid): return db.execute("select code from tickets where reservation_id=?",(rid,)).fetchone()[0]
payload=wb2(code_of(res["reservationId"]))
check("7b QR dynamique calculé", payload.startswith(f"WB2.{code}."), payload)
other=p.get(B+"/espace/reservations/999999"); 
# 8. Scan
d,_=login(f"drv{ts}@test.dz","Test2026!x")
old=wb2(code, time.time()*1000-5*60*1000)
check("8-a capture d'écran de 5 min refusée (QR expiré)", d.post(B+"/api/chauffeur/billet/verifier",json={"payload":old}).json().get("result")=="qr_expired")
wb1="WB1."+code+".AAAAAAAAAAAAAAAAAAAAAA"
check("8-b ancien QR fixe refusé", d.post(B+"/api/chauffeur/billet/verifier",json={"payload":wb1}).json().get("result")=="qr_expired")
parts=payload.split("."); tampered=".".join([parts[0],parts[1],str(int(time.time()*1000)//30000+0),parts[3][:-1]+("A" if parts[3][-1]!="A" else "B")])
check("8-c heure ou signature modifiée = invalide", d.post(B+"/api/chauffeur/billet/verifier",json={"payload":tampered}).json().get("result")=="invalid")
mv=d.post(B+"/api/chauffeur/billet/verifier",json={"payload":code}).json()
check("8-d saisie manuelle du code : acceptée avec contrôle d'identité", mv.get("result")=="valid" and mv.get("manual") is True, mv)
v1=d.post(B+"/api/chauffeur/billet/verifier",json={"payload":payload}).json(); check("8 vérification billet valide", v1.get("result")=="valid", v1)
v2=d.post(B+"/api/chauffeur/billet/valider",json={"payload":payload}).json(); check("8b validation embarquement", v2.get("result")=="validated", v2)
st=db.execute("select status from tickets where code=?",(code,)).fetchone()[0]; check("8c statut Utilisé", st=="used", st)
# 9. Déjà utilisé
v3=d.post(B+"/api/chauffeur/billet/valider",json={"payload":payload}).json(); check("9 billet déjà utilisé refusé", v3.get("result")=="already_used", v3)
forged=payload[:-3]+("AAA" if not payload.endswith("AAA") else "BBB")
v4=d.post(B+"/api/chauffeur/billet/verifier",json={"payload":forged}).json(); check("9b QR falsifié = invalide", v4.get("result")=="invalid", v4)
# billet d'une autre ligne
o2=loc["offers"][0]; r=p.post(B+"/api/reservations",json={"routeId":o2["routeId"],"direction":o2["direction"],"departAt":o2["departAt"],"seats":1}).json()
pl2=wb2(code_of(r['reservationId']))
v5=d.post(B+"/api/chauffeur/billet/valider",json={"payload":pl2}).json(); check("9c mauvaise ligne refusée", v5.get("result")=="wrong_line", v5)
# annulation puis scan
c=p.post(B+f"/api/reservations/{r['reservationId']}/annuler"); check("9d annulation", c.ok, c.text)
# chauffeur démo sur TO-ALG? démo = TO-ALG; testons billet annulé avec chauffeur assigné TO-AZG -> on réaffecte
a.post(B+f"/api/admin/utilisateurs/{did}",json={"action":"assign","routeId":o2["routeId"]})
v6=d.post(B+"/api/chauffeur/billet/valider",json={"payload":pl2}).json(); check("9e billet annulé non validable", v6.get("result")=="cancelled", v6)
# 10. Restrictions de rôles
rr=d.post(B+"/api/reservations",json={"routeId":o["routeId"],"direction":o["direction"],"departAt":o["departAt"],"seats":1}); check("10 chauffeur ne peut pas réserver", rr.status_code==403, rr.status_code)
rr=p.post(B+"/api/chauffeur/billet/valider",json={"payload":payload}); check("10b passager ne peut pas scanner", rr.status_code in (401,403), rr.status_code)
rr=S().post(B+"/api/chauffeur/billet/valider",json={"payload":payload}); check("10c anonyme ne peut pas scanner", rr.status_code in (401,403), rr.status_code)
rr=p.post(B+"/api/admin/trajets",json={}); check("10d passager pas d'accès admin", rr.status_code in (401,403), rr.status_code)
rr=requests.get(B+"/console"); check("10e /console caché (404)", rr.status_code==404, rr.status_code)
rr=d.get(B+"/espace/reservations",allow_redirects=False); check("10f chauffeur redirigé hors Mes réservations", rr.status_code in (302,303,307,308), rr.status_code)
other=d.get(B+f"/espace/reservations/{res['reservationId']}",allow_redirects=False); check("10g billet d'autrui inaccessible", other.status_code!=200 or code not in other.text, other.status_code)
pend,_,_=signup(f"drv2{ts}@test.dz",True); rr=pend.post(B+"/api/chauffeur/billet/verifier",json={"payload":payload}); check("10h chauffeur non validé ne scanne pas", rr.status_code in (401,403), rr.status_code)
# 11. Admin géographie & trajets
w=a.post(B+"/api/admin/geo/wilayas",json={"id":59,"nameFr":"Test Wilaya","nameAr":"تجربة"}); check("11 admin ajoute wilaya", w.ok, w.text)
dw=a.delete(B+"/api/admin/geo/wilayas/15"); check("11b suppression wilaya utilisée refusée", dw.status_code==409, dw.status_code)
dw=a.delete(B+"/api/admin/geo/wilayas/59"); check("11c suppression wilaya libre", dw.ok, dw.text)
tr=a.post(B+"/api/admin/trajets",json={"code":"TO-TST","originCommuneId":C["Tizi Ouzou"],"destCommuneId":C["Larbaâ Nath Irathen"] if "Larbaâ Nath Irathen" in C else C["Azazga"],"via":[],"priceDa":100,"durationMin":40,"seats":30,"departures":["09:00","17:00"]}); check("11d admin crée trajet", tr.ok, tr.text)
# 12. Avis trajet (après voyage) & avis app
av=p.post(B+f"/api/reservations/{res['reservationId']}/avis",json={"rating":5,"comment":"Trajet très agréable, chauffeur ponctuel."}); check("12 avis trajet après embarquement", av.ok, av.text)
ap=p.post(B+"/api/avis",json={"rating":5,"comment":"Application super pratique pour réserver."}); check("12b avis application (modéré)", ap.ok, ap.text)
h=requests.get(B+"/").text; check("12c accueil sans capteurs", "ESP32" not in h and "capteur" not in h.lower())
# 13. Atomicité : 5 scans simultanés du même billet -> 1 seul validé
from concurrent.futures import ThreadPoolExecutor
o3=loc["offers"][1]; r=p.post(B+"/api/reservations",json={"routeId":o3["routeId"],"direction":o3["direction"],"departAt":o3["departAt"],"seats":1}).json()
pl3=wb2(code_of(r['reservationId']))
with ThreadPoolExecutor(5) as ex: outs=list(ex.map(lambda _: d.post(B+"/api/chauffeur/billet/valider",json={"payload":pl3}).json().get("result"), range(5)))
check("13 scans simultanés : un seul validé", outs.count("validated")==1 and outs.count("already_used")==4, outs)
print(f"\n{sum(x[1] for x in R)}/{len(R)} tests OK")
