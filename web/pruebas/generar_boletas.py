# generar_boletas.py — crea boletas ficticias (4 diseños) y las degrada con sombra, inclinación, desenfoque y ruido.
# Uso: python generar_boletas.py 3      (3 = semilla; otra semilla da otras fotos)
import os; os.makedirs('t',exist_ok=True)
import segno,json,cv2,numpy as np,asyncio
from playwright.async_api import async_playwright
def ruc(b):
    s=sum(int(a)*f for a,f in zip(b,[5,4,3,2,7,6,5,4,3,2])); return b+str((11-s%11)%10)
R=[]; SEED=__import__('sys').argv[1]
def add(k,html,total,items,fecha,num,rc,qr=True,w=380,font="'DejaVu Sans Mono',monospace",fs=13):
    q=''
    if qr:
        s,n=num.split('-'); segno.make(f"{rc}|03|{s}|{n}|{total*18/118:.2f}|{total:.2f}|{fecha}|1|00000000|aB3+/x=",error='m').save(f't/{k}_q.png',scale=4)
        import base64; q='<center><img width=130 src="data:image/png;base64,'+base64.b64encode(open(f't/{k}_q.png','rb').read()).decode()+'"></center>'
    R.append(dict(k=k,html=f'<body style="margin:0"><div id=b style="width:{w}px;padding:16px;background:#fff;color:#111;font:{fs}px/1.35 {font}">{html}{q}</div>',total=round(total*100),items=items,fecha=fecha,num=num,ruc=rc))
row=lambda a,b:f'<div style="display:flex;justify-content:space-between;gap:12px"><span>{a}</span><span>{b}</span></div>'
c=lambda s:f'<div style="text-align:center">{s}</div>'
r1,r2,r3,r4=ruc('2061234567'),ruc('2055443322'),ruc('1045678912'),ruc('2050011223')
# súper: nombre primero, código de barras, "cant x precio" abajo, descuento
add('super',c('<b>MERCADO EL ROBLE S.A.C.</b>')+c('Av. Los Pinos 450 - Lima')+c('RUC: '+r1)+c('BOLETA DE VENTA ELECTRONICA')+c('B014-00238841')+'Fecha: 14/11/2026 Hora: 18:42<br>Cajero: 07<hr>'+row('DESCRIPCION','IMPORTE')+'<hr>'+row('LECHE EVAPORADA 400G','')+row('&nbsp;&nbsp;3 x 4.20','12.60')+row('ARROZ EXTRA 5KG','')+row('&nbsp;&nbsp;1 x 23.90','23.90')+row('DSCTO PROMO ARROZ','-3.00')+row('DETERGENTE FLORAL 2KG','')+row('&nbsp;&nbsp;1 x 18.50','18.50')+row('YOGURT FRESA 1L','')+row('&nbsp;&nbsp;2 x 6.75','13.50')+'<hr>'+row('OP. GRAVADA S/','55.51')+row('IGV 18% S/','9.99')+row('<b>TOTAL S/</b>','<b>65.50</b>')+'SON: SESENTA Y CINCO CON 50/100 SOLES<br>',65.50,[1260,2390,-300,1850,1350],'2026-11-14','B014-00238841',r1)
# farmacia: tabla de 4 columnas, nombre que ocupa 2 filas
t=lambda rows:'<table style="width:100%;font:inherit;border-collapse:collapse">'+''.join('<tr>'+''.join(f'<td style="vertical-align:top;text-align:{"right" if i>1 else "left"};padding:2px 3px">{x}</td>' for i,x in enumerate(r))+'</tr>' for r in rows)+'</table>'
add('farmacia',c('<b>BOTICA SAN MARTIN E.I.R.L.</b>')+c('RUC '+r2)+c('Jr. Unión 233 Cusco')+c('BOLETA DE VENTA ELECTRÓNICA')+c('B001-4521')+'FECHA DE EMISIÓN: 03/12/2026<br>CLIENTE: VARIOS<hr>'+t([['CANT','DESCRIPCIÓN','P.UNIT','TOTAL'],['2','PARACETAMOL 500MG TAB X 10','3.50','7.00'],['1','ALCOHOL MEDICINAL 70° FRASCO 500 ML','8.90','8.90'],['1','VENDA ELASTICA 4 PULG','6.50','6.50']])+'<hr>'+row('OP. GRAVADA','18.98')+row('I.G.V. 18%','3.42')+row('IMPORTE TOTAL','22.40')+'SON: VEINTIDOS CON 40/100 SOLES<br>',22.40,[700,890,650],'2026-12-03','B001-4521',r2,font='Arial',w=400)
# restaurante sin código, una fila por producto
add('restaurante',c('<b>RESTAURANTE LA HUERTA</b>')+c('R.U.C. '+r3)+c('Boleta Electrónica B003-000917')+'Fecha: 20-12-2026  Mesa: 4<hr>'+t([['Cant.','Producto','','Importe'],['2','Menú ejecutivo','','30.00'],['1','Ceviche mixto','','38.00'],['3','Chicha morada vaso','','12.00']])+'<hr>'+row('<b>TOTAL A PAGAR S/</b>','<b>80.00</b>')+c('Gracias por su visita'),80,[3000,3800,1200],'2026-12-20','B003-000917',r3,qr=False,font='Georgia',fs=14,w=340)
# grifo: cantidad decimal
add('grifo',c('<b>ESTACION DE SERVICIOS NORTE S.A.</b>')+c('RUC: '+r4)+c('BOLETA DE VENTA ELECTRONICA')+c('B110-00077120')+'Fecha emision: 18/12/2026 07:15:09<br>Placa: ABC-123<hr>'+t([['Cant','Descripcion','Precio','Total'],['8.013','GASOHOL REGULAR GLN','15.60','125.00']])+'<hr>'+row('Op. Gravada','105.93')+row('IGV','19.07')+row('TOTAL','S/ 125.00')+'Son: CIENTO VEINTICINCO CON 00/100 SOLES<br>',125,[12500],'2026-12-18','B110-00077120',r4)
rng=np.random.default_rng(int(__import__('sys').argv[1]))
def foto(im,nivel):
    h,w=im.shape[:2]; p=int(w*.18); H,W=h+2*p,w+2*p
    x,y=np.meshgrid(np.linspace(0,1,W),np.linspace(0,1,H)); wood=np.stack([50+18*np.sin(y*90+3*np.sin(x*6)),78+20*np.sin(y*90+3*np.sin(x*6)),115+22*np.sin(y*90+3*np.sin(x*6))],2)
    s=[0,.012,.03][nivel]; j=rng.uniform(-s,s,(4,2))*w
    a=np.radians([0,2.5,-6][nivel]); M=np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]]); ce=np.array([W/2,H/2])
    src=np.float32([[0,0],[w,0],[w,h],[0,h]]); dst=np.float32((src+p-ce)@M.T+ce+j); T=cv2.getPerspectiveTransform(src,dst)
    a=cv2.warpPerspective(im.astype(np.float32),T,(W,H),flags=cv2.INTER_CUBIC); m=cv2.warpPerspective(np.ones((h,w),np.float32),T,(W,H))[...,None]
    o=wood*(1-m)+a*[1,.94,.86][nivel]*m; sh=1-[0,.3,.5][nivel]/(1+np.exp(-(x*.8+y*.5-.65)*14)); o=o*sh[...,None]
    o=cv2.GaussianBlur(o,(0,0),[.3,1.1,1.9][nivel]); o+=rng.normal(0,[0,5,10][nivel],o.shape); return np.clip(o,0,255).astype(np.uint8)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome'); pg=await b.new_page(device_scale_factor=3)
        for r in R:
            await pg.set_content(r['html']); await pg.locator('#b').screenshot(path=f"t/{r['k']}.png"); im=cv2.imread(f"t/{r['k']}.png")
            for n in(1,2): cv2.imwrite(f"t/{r['k']}_{n}_{SEED}.jpg",foto(im,n),[1,[0,85,70][n]])
        await b.close()
asyncio.run(main())
T=[]
for r in R:
    for f in(f"{r['k']}.png",f"{r['k']}_1_{SEED}.jpg",f"{r['k']}_2_{SEED}.jpg"): T.append(dict(f='t/'+f,**{k:r[k] for k in('total','items','fecha','num','ruc')}))
json.dump(T,open(f'casos_{SEED}.json','w'))
