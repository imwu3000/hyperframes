using System;
using System.IO;
using System.Text;
using System.Runtime.InteropServices;
using System.ComponentModel;
using System.Diagnostics;

// No job handles are inherited. Windows tears down the entire tree on last handle close.
sealed class Group : IDisposable {
    [StructLayout(LayoutKind.Sequential)] struct Startup {
        public int cb;
        public IntPtr reserved, desktop, title;
        public int x,y,xsize,ysize,xcount,ycount,fill,flags;
        public short show,cbReserved;
        public IntPtr reserved2,input,output,error;
    }
    [StructLayout(LayoutKind.Sequential)] struct Info {
        public IntPtr process,thread;
        public int pid,tid;
    }
    [DllImport("kernel32.dll",SetLastError=true)] static extern IntPtr CreateJobObject(IntPtr attrs,string name);
    [DllImport("kernel32.dll",SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job,int type,IntPtr data,int len);
    [DllImport("kernel32.dll",SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
    [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateJobObject(IntPtr job,uint code);
    [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateProcess(IntPtr proc,uint code);
    [DllImport("kernel32.dll",SetLastError=true)] static extern uint ResumeThread(IntPtr thread);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern bool CreateProcess(string exe,StringBuilder cmd, IntPtr pa,IntPtr ta,bool inherit,uint flags,IntPtr env,string cwd,ref Startup startup,out Info info);
    IntPtr handle;
    public Group() {
        handle=CreateJobObject(IntPtr.Zero,null);
        if(handle==IntPtr.Zero) throw new Win32Exception();
        // JOBOBJECT_EXTENDED_LIMIT_INFORMATION on x64, LimitFlags @ 16.
        byte[] buf=new byte[144];
        BitConverter.GetBytes(0x2000).CopyTo(buf,16);
        IntPtr data=Marshal.AllocHGlobal(buf.Length);
        try {
            Marshal.Copy(buf,0,data,buf.Length);
            if(!SetInformationJobObject(handle,9,data,buf.Length)) throw new Win32Exception();
        } catch { Dispose(); throw; }
        finally { Marshal.FreeHGlobal(data); }
    }
    public Process Run(string root,string cwd,string mode,string arg) {
        string node=Path.Combine(root,@"runtime\node\node.exe");
        string script=Path.Combine(root,@"launcher\run.cjs");
        var cmd=new StringBuilder("\""+node+"\" \""+script+"\" "+mode+" \""+arg+"\"");
        Startup s=new Startup(); s.cb=Marshal.SizeOf(s);
        Info info;
        // CREATE_SUSPENDED | CREATE_NO_WINDOW. Never allow a child to spawn outside this job.
        if(!CreateProcess(node,cmd,IntPtr.Zero,IntPtr.Zero,false,0x08000004,IntPtr.Zero,cwd,ref s,out info)) throw new Win32Exception();
        try {
            if(!AssignProcessToJobObject(handle,info.process)) throw new Win32Exception();
            var child=Process.GetProcessById(info.pid);
            var processHandle=child.Handle;
            if(ResumeThread(info.thread)==uint.MaxValue) throw new Win32Exception();
            return child;
        } catch { TerminateProcess(info.process,1); throw; }
        finally { CloseHandle(info.thread); CloseHandle(info.process); }
    }
    public void Dispose() {
        if(handle!=IntPtr.Zero) {
            TerminateJobObject(handle,1);
            CloseHandle(handle);
            handle=IntPtr.Zero;
        }
    }
}
