# medir_lectura.py — lee cada imagen con y sin el código QR y compara con los datos correctos.
# Uso: python medir_lectura.py [semilla]
import json,asyncio,sys,os,functools,threading,http.server
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
raiz=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=raiz)); threading.Thread(target=srv.serve_forever,daemon=True).start()
from playwright.async_api import async_playwright
T=json.load(open(f"casos_{sys.argv[1] if len(sys.argv)>1 else '3'}.json")); V=False
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome'); pg=await b.new_page(); pg.on('pageerror',lambda e:print('ERR',e))
        await pg.goto(f'http://127.0.0.1:{srv.server_port}/pruebas/prueba.html'); ok_qr=ok_ocr=tot=0; out=[]
        for c in T:
            if V and sys.argv[1] not in c['f']: continue
            tot+=1
            await pg.set_input_files('#f',c['f'])
            res=await pg.evaluate("""async ()=>{const o=await Motor.leer(f.files[0]);const {lienzo,...con}=o;const sin={...con,...Lector.leerBoleta(o.palabras,null)};return {con,sin}}""")
            s,n=c['num'].split('-'); w=dict(c,num=s+'-'+str(int(n)))
            for sin,r in (([1,res['sin']],) if V else ([0,res['con']],[1,res['sin']])):
                got=dict(total=r['total'],items=[i['importe'] for i in r['items']],fecha=r['fecha'],num=r['serie']+'-'+r['numero'],ruc=r['ruc'])
                bad=[k for k in got if got[k]!=w[k]]
                if not bad:
                    if sin: ok_ocr+=1
                    else: ok_qr+=1
                print(('sinQR ' if sin else 'conQR '),c['f'].split('/')[-1],'cod' if r['hayCodigo'] else '---',r['ms'],r['calidad'],r['origen']['total'],r['revision'][0][0],r['comercio'],'| FALLA '+str({k:got[k] for k in bad}) if bad else '| OK')
                if V or (sin and bad): print('\n'.join(r['filas']))
                if sin: print('    ',[(i['desc'],i['cant'],i['pu'],i['importe']) for i in r['items']])
            out.append(dict(f=c['f'],palabras=res['con']['palabras'],w=w))
        print(f'Resumen: conQR {ok_qr}/{tot} OK | sinQR {ok_ocr}/{tot} OK')
        await b.close()
asyncio.run(main())
