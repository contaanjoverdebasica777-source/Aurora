import urllib.request, urllib.error, json, base64
URL = "https://kysxfiaykzqzfwwznmxj.supabase.co"
KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt5c3hmaWF5a3pxemZ3d3pubXhqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NjkyNTMsImV4cCI6MjExMjA0NTI1M30.K_TaThA_SAisunkAkYbEx3MPY8MZi_mOQXshnlj_jAk"
print("tamanho da chave:", len(KEY))
try:
  payload = json.loads(base64.urlsafe_b64decode(KEY.split('.')[1]+'=='))
  print("projeto dentro da chave:", payload.get('ref'))
except Exception as e:
  print("chave quebrada, tem quebra de linha:", e)
data = json.dumps({"username":"teste2","password":"123","data":{}}).encode()
req = urllib.request.Request(URL+"/rest/v1/players", data=data, headers={"apikey":KEY,"Authorization":"Bearer "+KEY,"Content-Type":"application/json","Prefer":"return=representation"})
try:
  print(urllib.request.urlopen(req).read().decode())
except urllib.error.HTTPError as e:
  print("ERRO:", e.code)
  print("RESPOSTA DO SUPABASE:", e.read().decode())
