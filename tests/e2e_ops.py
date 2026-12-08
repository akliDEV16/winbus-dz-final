"""Tests : liste d'attente, car supplémentaire, place libérée, objets perdus, arrivée aux arrêts, favoris."""
import requests, time, datetime, sqlite3, subprocess, re
B="http://localhost:3200"; H={"Origin":B,"Content-Type":"application/json"}; R=[]
def check(n,c,i=""): R.append(bool(c)); print("PASS" if c else "FAIL", n, "" if c else i)
class Sess(requests.Session):
    def request(self,*a,**k):
        r=super().request(*a,**k)
        for c in self.cookies: c.secure=False
        return r
def S(): s=Sess(); s.headers.update(H); return s
def signup(email,driver=False):
    s=S(); r=s.post(B+"/api/auth/inscription",json={"name":"Test "+email[:6],"email":email,"password":"Test2026!x","confirm":"Test2026!x","wantsDriver":driver,"locale":"fr","consent":True}).json()
    s.post(B+"/api/auth/verification",json={"email":email,"code":r.get("demoCode")}); return s
db=sqlite3.connect("data/winbus.db",isolation_level=None,timeout=10)
def notif(email,kind): return db.execute("select count(*) from notifications n join users u on u.id=n.user_id where u.email=? and n.kind=?",(email,kind)).fetchone()[0]
ts=str(int(time.time())); A,Bm,C=f"a{ts}@t.dz",f"b{ts}@t.dz",f"c{ts}@t.dz"
pa,pb,pc=signup(A),signup(Bm),signup(C)
adm=S(); r=adm.post(B+"/api/auth/admin",json={"email":"admin@winbus.dz","password":"WinBus-Admin-2026!"}).json(); adm.post(B+"/api/auth/admin-verification",json={"email":"admin@winbus.dz","code":r.get("demoCode")})
geo=requests.get(B+"/api/geo").json(); Cm={c["name"]:c["id"] for c in geo["communes"]}
tom=(datetime.datetime.now(datetime.UTC)+datetime.timedelta(days=1)).strftime("%Y-%m-%d")
offers=requests.get(B+"/api/trajets",params={"from":Cm["Tizi Ouzou"],"to":Cm["Azazga"],"date":tom,"seats":1}).json()["offers"]
o=offers[-1]  # dernier départ de la journée
res=pa.post(B+"/api/reservations",json={"routeId":o["routeId"],"direction":o["direction"],"departAt":o["departAt"],"seats":1}).json()
# Le départ devient complet
db.execute("update trips set seats=1 where route_id=? and direction=? and depart_at=?",(o["routeId"],o["direction"],o["departAt"]))
full=requests.get(B+"/api/trajets",params={"from":Cm["Tizi Ouzou"],"to":Cm["Azazga"],"date":tom,"seats":1}).json()["offers"]
check("1 départ complet affiché", [x for x in full if x["departAt"]==o["departAt"]][0]["seatsLeft"]==0)
rb=pb.post(B+"/api/reservations",json={"routeId":o["routeId"],"direction":o["direction"],"departAt":o["departAt"],"seats":1}); check("1b réservation refusée (complet)", rb.status_code==409)
w=pb.post(B+"/api/attente",json={"routeId":o["routeId"],"direction":o["direction"],"departAt":o["departAt"],"seats":1}); check("2 inscription liste d'attente", w.ok, w.text)
w=pc.post(B+"/api/attente",json={"routeId":o["routeId"],"direction":o["direction"],"departAt":o["departAt"],"seats":6}); check("2b 2e voyageur en attente", w.ok, w.text)
check("3 alerte admin « car supplémentaire » (app + e-mail)", notif("admin@winbus.dz","extra_bus")>=1)
page=adm.get(B+"/console/exploitation"); check("3b /console reste caché", page.status_code==404)
c=pa.post(B+f"/api/reservations/{res['reservationId']}/annuler"); check("4 annulation", c.ok, c.text)
check("4b voyageurs en attente prévenus : place libérée", notif(Bm,"seat_freed")==1 and notif(C,"seat_freed")==1)
# nouvelle demande puis car supplémentaire
pb.post(B+"/api/attente",json={"routeId":o["routeId"],"direction":o["direction"],"departAt":o["departAt"],"seats":2})
rf=adm.post(B+"/api/admin/renfort",json={"routeId":o["routeId"],"direction":o["direction"],"departAt":o["departAt"],"extraSeats":30}); check("5 admin ajoute un car supplémentaire", rf.ok and rf.json()["seats"]==31, rf.text)
check("5b voyageur en attente prévenu du car ajouté", notif(Bm,"extra_bus_added")==1)
rb=pb.post(B+"/api/reservations",json={"routeId":o["routeId"],"direction":o["direction"],"departAt":o["departAt"],"seats":2}); check("5c réservation possible après renfort", rb.ok, rb.text)
check("5d passager ne peut pas ajouter de car", pa.post(B+"/api/admin/renfort",json={"routeId":1,"direction":0,"departAt":o["departAt"],"extraSeats":5}).status_code==403)
# objets perdus
rid=rb.json()["reservationId"]
lo=pb.post(B+"/api/objets-perdus",json={"reservationId":rid,"description":"Sac à dos noir, rangée 4"}); check("6 déclaration objet perdu", lo.ok, lo.text)
check("6b admin prévenu", notif("admin@winbus.dz","lost_item")>=1)
check("6c autrui ne peut pas déclarer sur ce billet", pc.post(B+"/api/objets-perdus",json={"reservationId":rid,"description":"test vol"}).status_code==404)
lid=db.execute("select id from lost_items where reservation_id=?",(rid,)).fetchone()[0]
up=adm.post(B+f"/api/admin/objets-perdus/{lid}",json={"status":"found","note":"À récupérer au guichet de la gare"}); check("7 admin : objet retrouvé", up.ok, up.text)
check("7b voyageur prévenu (app + e-mail)", notif(Bm,"lost_item")==1)
# arrivée aux arrêts (GPS du chauffeur démo sur TO-ALG)
rt=db.execute("select id from routes where code='TO-ALG'").fetchone()[0]; now=int(time.time()*1000)
db.execute("insert into trips(route_id,direction,depart_at,seats,created_at) values(?,0,?,45,?)",(rt,now-10*60000,now)) if "created_at" in [x[1] for x in db.execute("pragma table_info(trips)")] else db.execute("insert into trips(route_id,direction,depart_at,seats) values(?,0,?,45)",(rt,now-10*60000))
tid=db.execute("select id from trips where route_id=? and depart_at=?",(rt,now-10*60000)).fetchone()[0]
uid=db.execute("select id from users where email=?",(A,)).fetchone()[0]
db.execute("insert into reservations(code,user_id,trip_id,seats,status,created_at) values(?,?,?,1,'confirmed',?)",("WB-ARR"+ts[-3:],uid,tid,now))
drv=S(); drv.post(B+"/api/auth/connexion",json={"email":"chauffeur@winbus.dz","password":"Demo2026!"})
g=drv.post(B+"/api/chauffeur/position",json={"direction":0,"lat":36.7333,"lng":3.9667,"speedKmh":60}); check("8 GPS chauffeur à Draâ Ben Khedda", g.ok, g.text); time.sleep(1.5)
check("8b voyageur prévenu de l'arrivée à l'arrêt", notif(A,"arrival")==1)
drv.post(B+"/api/chauffeur/position",json={"direction":0,"lat":36.7334,"lng":3.9668,"speedKmh":5}); time.sleep(1.5); check("8c pas de doublon", notif(A,"arrival")==1)
drv.post(B+"/api/chauffeur/position",json={"direction":0,"lat":36.7754,"lng":3.0589,"speedKmh":5}); time.sleep(1.5); check("8d arrivée à destination (Alger)", notif(A,"arrival")==2)
t=db.execute("select title from notifications n join users u on u.id=n.user_id where u.email=? and kind='arrival' order by n.id",(A,)).fetchall(); check("8e textes", "Draâ Ben Khedda" in t[0][0] and "Alger" in t[1][0], t)
# favoris : A a réservé 2 fois TO-AZG
for x in offers[:2]: pa.post(B+"/api/reservations",json={"routeId":x["routeId"],"direction":x["direction"],"departAt":x["departAt"],"seats":1})
html=re.sub(r"<!-- -->","",pa.get(B+"/voyages").text); check("9 trajet répété = favori automatique", "Tizi Ouzou → Azazga · 2 voyages" in html)
pc.post(B+"/api/reservations",json={"routeId":offers[3]["routeId"],"direction":0,"departAt":offers[3]["departAt"],"seats":1})
h2=re.sub(r"<!-- -->","",pc.get(B+"/voyages").text); check("9b pas de favori après 1 seule réservation", " voyages</button>" not in h2 and "· 1 voyages" not in h2)
tk=pb.get(B+f"/espace/reservations/{rid}").text; check("10 billet : formulaire objet perdu + suivi", "Objet perdu dans le car" in tk and "Retrouvé" in tk)
# 11. Annulation refusée à moins de 30 min du départ
rid2=db.execute("select id from reservations where code=?",("WB-ARR"+ts[-3:],)).fetchone()[0]
db.execute("insert into tickets(reservation_id,code,status,created_at) values(?,?,'valid',?)",(rid2,"T-ARR"+ts,now))
lc=pa.post(B+f"/api/reservations/{rid2}/annuler"); check("11 annulation refusée à moins de 30 min", lc.status_code==409, lc.text)
print(f"\n{sum(R)}/{len(R)} tests OK")
