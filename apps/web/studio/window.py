"""Saves a picture of a process window, including its tabs: window.py <pid> <png>"""
import sys, ctypes
from ctypes import wintypes
from PIL import Image
u=ctypes.windll.user32; u.SetProcessDPIAware()
pid=int(sys.argv[1]); found=[]
@ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
def each(h,_):
    p=wintypes.DWORD(); u.GetWindowThreadProcessId(h,ctypes.byref(p))
    if p.value==pid and u.IsWindowVisible(h) and u.GetWindowTextLengthW(h): found.append(h)
    return True
u.EnumWindows(each,0)

g=ctypes.windll.gdi32; h=wintypes.HWND(found[0]); r=wintypes.RECT(); u.GetWindowRect(h,ctypes.byref(r))
w,t=r.right-r.left,r.bottom-r.top
for f in (u.GetWindowDC,g.CreateCompatibleDC,g.CreateCompatibleBitmap): f.restype=ctypes.c_void_p
dc=ctypes.c_void_p(u.GetWindowDC(h)); m=ctypes.c_void_p(g.CreateCompatibleDC(dc)); b=ctypes.c_void_p(g.CreateCompatibleBitmap(dc,w,t))
g.SelectObject(m,b); u.PrintWindow(h,m,2)
head=(ctypes.c_uint32*10)(40,w,(-t)&0xffffffff,1|(32<<16),0,0,0,0,0,0)
buf=ctypes.create_string_buffer(w*t*4); g.GetDIBits(m,b,0,t,buf,head,0)
Image.frombuffer("RGB",(w,t),buf,"raw","BGRX",0,1).save(sys.argv[2])
