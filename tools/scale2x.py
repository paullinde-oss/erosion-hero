"""Scale2x (EPX) pixel-art doubling: every pixel becomes 2x2, and diagonal edges get smoothed instead of
staircased. Used to bring 2x sprites up to the game's 4x canvas without new art."""
from PIL import Image
def scale2x(im):
    im=im.convert('RGBA'); W,H=im.size; s=im.load(); o=Image.new('RGBA',(W*2,H*2)); d=o.load()
    g=lambda x,y: s[min(max(x,0),W-1), min(max(y,0),H-1)]
    for y in range(H):
        for x in range(W):
            P=s[x,y]; A=g(x,y-1); B=g(x+1,y); C=g(x-1,y); D=g(x,y+1)
            e0=e1=e2=e3=P
            if C==A and C!=D and A!=B: e0=A
            if A==B and A!=C and B!=D: e1=B
            if D==C and D!=B and C!=A: e2=C
            if B==D and B!=A and D!=C: e3=D
            d[2*x,2*y]=e0; d[2*x+1,2*y]=e1; d[2*x,2*y+1]=e2; d[2*x+1,2*y+1]=e3
    return o
