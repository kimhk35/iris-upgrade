# 설명서 PDF 줄이기(build.mjs 다음): 투명하지 않은 그림만 JPEG 로. 사용: python shrink-pdf.py <원본.pdf> <결과.pdf> — 투명 그림·표지 무늬는 건드리지 않는다
import sys,io,pypdf
from pypdf.generic import NameObject,NumberObject
from PIL import Image
src,out=sys.argv[1:3]
w=pypdf.PdfWriter(clone_from=src); n=0
for o in list(w._objects):
    o=o.get_object() if o is not None else None
    if not isinstance(o,pypdf.generic.StreamObject) or o.get('/Subtype')!='/Image' or '/SMask' in o or o.get('/ImageMask') or o.get('/Filter')=='/DCTDecode': continue
    W,H=o['/Width'],o['/Height']
    if W*H<40000 or o.get('/BitsPerComponent')!=8: continue
    raw=o.get_data()
    if len(raw)!=W*H*3: continue
    b=io.BytesIO(); Image.frombytes('RGB',(W,H),raw).save(b,'JPEG',quality=78)
    o._data=b.getvalue(); 
    if hasattr(o,'decoded_self'): o.decoded_self=None
    o[NameObject('/Filter')]=NameObject('/DCTDecode'); o.pop('/DecodeParms',None); o[NameObject('/Length')]=NumberObject(len(o._data)); n+=1
w.write(out); print('images',n)
