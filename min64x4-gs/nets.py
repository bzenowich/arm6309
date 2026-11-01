import re
t=open('m64.net').read()
# tokenize s-expr
tok=re.findall(r'\(|\)|"(?:[^"\\]|\\.)*"|[^\s()]+',t)
def parse(i):
    l=[];i+=1
    while tok[i]!=')':
        if tok[i]=='(':
            x,i=parse(i);l.append(x)
        else: l.append(tok[i].strip('"'));i+=1
    return l,i+1
root,_=parse(0)
def find(l,k): return [x for x in l if isinstance(x,list) and x and x[0]==k]
comps=find(root,'components')[0]; nets=find(root,'nets')[0]
val={}
for c in find(comps,'comp'):
    ref=find(c,'ref')[0][1]; v=find(c,'value')[0][1]; val[ref]=v
with open('comps.txt','w') as f:
    for r in sorted(val): f.write(f'{r} {val[r]}\n')
with open('nets.txt','w') as f:
  for n in find(nets,'net'):
    name=find(n,'name')[0][1]; out=[]
    for nd in find(n,'node'):
        r=find(nd,'ref')[0][1]; p=find(nd,'pin')[0][1]; pf=find(nd,'pinfunction'); out.append(f'{r}.{p}' + (f'({pf[0][1]})' if pf else ''))
    f.write(f'{name}: {" ".join(out)}\n')
