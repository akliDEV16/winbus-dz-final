"""Un ancien cookie de connexion ne doit jamais ouvrir un compte après recréation de la base."""
import requests, subprocess, time, os, sys
B="http://localhost:3200"; H={"Origin":B,"Content-Type":"application/json"}
def start():
    subprocess.Popen("PORT=3200 npm start > /tmp/wb.log 2>&1", shell=True, stdin=subprocess.DEVNULL, start_new_session=True); time.sleep(7)
def stop():
    subprocess.run("pkill -f next-server", shell=True); time.sleep(1)
R=[]
def check(n,c,i=""): R.append(bool(c)); print("PASS" if c else "FAIL", n, "" if c else i)
s=requests.Session(); s.headers.update(H)
r=s.post(B+"/api/auth/connexion",json={"email":"demo@winbus.dz","password":"Demo2026!"}).json()
for c in s.cookies: c.secure=False
check("1 connexion du compte démo", s.get(B+"/api/auth/moi").ok)
old=dict(s.cookies)
stop(); os.remove("data/winbus.db"); start()   # base recréée à zéro
t=requests.Session(); t.headers.update(H); t.cookies.update(old)
me=t.get(B+"/api/auth/moi")
check("2 ancien cookie après recréation de la base : refusé", me.status_code in (401,403) or not me.json().get("user"), me.text[:200])
rr=t.post(B+"/api/reservations",json={"routeId":7,"direction":0,"departAt":int(time.time()*1000)+86400000,"seats":1})
check("3 réservation impossible avec l'ancien cookie", rr.status_code==401, rr.status_code)
anon=requests.post(B+"/api/reservations",headers=H,json={"routeId":7,"direction":0,"departAt":int(time.time()*1000)+86400000,"seats":1})
check("4 réservation sans compte : refusée", anon.status_code==401, anon.status_code)
print(f"\n{sum(R)}/{len(R)} tests OK")
