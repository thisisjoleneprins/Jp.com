#!/usr/bin/env python3
"""Minimal text extractor for Apple Pages/Keynote packages (IWA). Needs: pip install python-snappy.
Prints each text storage; paragraph styling is not decoded, so headings are inferred by import_story.py."""
import sys, zipfile, os, io, snappy
def varint(b,i):
    r=s=0
    while True:
        c=b[i]; i+=1; r|=(c&0x7f)<<s; s+=7
        if c<0x80: return r,i
def unframe(data):
    out=bytearray(); i=0
    while i<len(data):
        t=data[i]; n=int.from_bytes(data[i+1:i+4],'little'); ch=data[i+4:i+4+n]; i+=4+n
        if t==0: out+=snappy.uncompress(ch)
        else: out+=ch
    return bytes(out)
def fields(b):
    i=0; res=[]
    while i<len(b):
        k,i=varint(b,i); f,w=k>>3,k&7
        if w==0: v,i=varint(b,i)
        elif w==2: l,i=varint(b,i); v=b[i:i+l]; i+=l
        elif w==1: v=b[i:i+8]; i+=8
        elif w==5: v=b[i:i+4]; i+=4
        else: raise ValueError
        res.append((f,w,v))
    return res
def archives(raw):
    i=0
    while i<len(raw):
        l,i=varint(raw,i); info=fields(raw[i:i+l]); i+=l
        ident=[v for f,w,v in info if f==1]
        for f,w,v in info:
            if f==2:
                mi=fields(v); typ=[x for ff,ww,x in mi if ff==1][0]; ln=[x for ff,ww,x in mi if ff==3][0]
                yield ident[0] if ident else None, typ, raw[i:i+ln]; i+=ln
def texts(path):
    z=None
    if os.path.isdir(path):
        idx=os.path.join(path,'Index.zip')
        if os.path.exists(idx): z=zipfile.ZipFile(idx)
        else:
            files={os.path.relpath(os.path.join(r,f),path):open(os.path.join(r,f),'rb').read() for r,_,fs in os.walk(path) for f in fs if f.endswith('.iwa')}
    else: z=zipfile.ZipFile(path)
    if z: files={n:z.read(n) for n in z.namelist() if n.endswith('.iwa')}
    out=[]
    for n in sorted(files, key=lambda x:(not x.endswith('Document.iwa'),x)):
        try: raw=unframe(files[n])
        except Exception as e: continue
        try: arcs=list(archives(raw))
        except Exception: arcs=[]
        for ident,typ,body in arcs:
            if typ==2001 or typ==2005:
                try:
                    for f,w,v in fields(body):
                        if f==3 and w==2:
                            t=v.decode('utf-8','replace')
                            if t.strip(): out.append((n,ident,typ,t))
                except Exception: pass
    return out
if __name__=='__main__':
    for n,ident,typ,t in texts(sys.argv[1]):
        print(f'##### [{n} id={ident} t={typ}]'); print(t.replace(' ','\n').replace(' ','\n'))
