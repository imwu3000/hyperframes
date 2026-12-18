using System;
using System.Drawing;
using System.Windows.Forms;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Threading;
using System.Linq;
using System.Collections.Generic;

sealed partial class Launcher : Form {
    static readonly string Root=AppDomain.CurrentDomain.BaseDirectory;
    static string Local(string p) { return Path.Combine(Root,p); }
    static readonly string Projects=Local("projects"), Outputs=Local("outputs"), Logs=Local(@"data\logs");
    static readonly Color Ink=Color.FromArgb(20,36,48), Green=Color.FromArgb(135,243,199), Gray=Color.FromArgb(88,108,118);
    readonly ComboBox list=new ComboBox();
    readonly System.Windows.Forms.Timer timer=new System.Windows.Forms.Timer();
    Label state,detail,export,status;
    Button start,stop,render;
    Group group;
    sealed class Session {
        public string Dir,Log;
        public Process Preview;
        public int Port;
        public DateTime Since;
    }
    readonly Dictionary<string,Session> sessions=new Dictionary<string,Session>(StringComparer.OrdinalIgnoreCase);
    readonly List<Process> browsers=new List<Process>();
    Process encoder;
    int logNumber;
    string dest,renderName;
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h,int n);
    [STAThread] static void Main(){
        SetProcessDPIAware();
        LoadLanguage();
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        string name=@"Local\HF_"+BitConverter.ToString(SHA256.Create().ComputeHash(Encoding.UTF8.GetBytes(Root.ToUpperInvariant()))).Replace("-","");
        bool owner;
        using(var gate=new Mutex(true,name,out owner)){
            if(!owner){
                foreach(var p in Process.GetProcessesByName(Process.GetCurrentProcess().ProcessName)) {
                    try { if(p.MainWindowHandle!=IntPtr.Zero && p.MainModule.FileName==Application.ExecutablePath) {
                        ShowWindow(p.MainWindowHandle,9); SetForegroundWindow(p.MainWindowHandle); break;
                    }} catch {}
                }
                return;
            }
            try {
                foreach(string d in new[]{Projects,Outputs,Logs}) Directory.CreateDirectory(d);
                Environment.SetEnvironmentVariable("NODE_OPTIONS",null);
                Environment.SetEnvironmentVariable("NODE_PATH",null);
                Environment.SetEnvironmentVariable("NODE_COMPILE_CACHE",null);
                Environment.SetEnvironmentVariable("TEMP",Directory.CreateDirectory(Local(@"data\temp")).FullName);
                Environment.SetEnvironmentVariable("TMP",Local(@"data\temp"));
                using(var form=new Launcher()) Application.Run(form);
            } catch(Exception ex) { MessageBox.Show(ex.Message,Caption,MessageBoxButtons.OK,MessageBoxIcon.Error); }
        }
    }
    Label TextAt(string value,int x,int y,int w,int h,float size,Color color,bool bold=false){
        var l=new Label{Text=value,ForeColor=color,AutoEllipsis=true,TextAlign=ContentAlignment.MiddleLeft,
            Font=new Font("Microsoft YaHei UI",size,bold?FontStyle.Bold:FontStyle.Regular),UseMnemonic=false};
        l.SetBounds(x,y,w,h); Controls.Add(l); return l;
    }
    Button ActionAt(string label,int x,int y,int w,int h,Action action,bool primary=false){
        var b=new Button{Text=label,FlatStyle=FlatStyle.Flat,BackColor=primary?Green:Color.White,
            ForeColor=Ink,Cursor=Cursors.Hand,Font=new Font("Microsoft YaHei UI",10F,FontStyle.Bold),UseVisualStyleBackColor=false};
        b.FlatAppearance.BorderSize=primary?0:1;
        b.FlatAppearance.BorderColor=Color.FromArgb(207,219,221);
        b.SetBounds(x,y,w,h); b.Click+=delegate{try{ action(); }catch(Exception e){ Error(e); }};
        Bind(b,label); Controls.Add(b); return b;
    }
    Launcher(){
        SuspendLayout();
        Text=Caption; StartPosition=FormStartPosition.CenterScreen; FormBorderStyle=FormBorderStyle.FixedSingle;
        MaximizeBox=false; BackColor=Color.FromArgb(244,248,248);
        AutoScaleDimensions=new SizeF(96,96); AutoScaleMode=AutoScaleMode.Dpi;
        ClientSize=new Size(660,438);
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        var head=TextAt("    HyperFrames",0,0,295,74,21,Color.White,true); head.BackColor=Ink;
        Paint+=delegate(object sender,PaintEventArgs e){
            using(var brush=new SolidBrush(Ink))e.Graphics.FillRectangle(brush,0,0,ClientSize.Width,head.Height);
        };
        var ver=TextAt("",295,0,188,74,10,Green,true); ver.BackColor=Ink;
        ver.TextAlign=ContentAlignment.MiddleRight;
        ver.Tag=new Func<string>(()=>T("local")+"   /   0.10.46");ver.Text=((Func<string>)ver.Tag)();
        LanguageMenu();
        Bind(TextAt("",28,90,300,26,10,Gray,true),"project");
        list.Font=new Font("Microsoft YaHei UI",12); list.DropDownStyle=ComboBoxStyle.DropDownList;
        list.SetBounds(30,123,325,34); list.DropDown+=delegate{RefreshList(list.Text);}; Controls.Add(list);
        list.SelectionChangeCommitted+=delegate{BeginInvoke(new Action(ShowSelection));};
        ActionAt("new",367,121,125,35,NewProject);
        ActionAt("folder",503,121,127,35,delegate{Open(list.SelectedIndex<0?Projects:Selected());});
        state=TextAt("",27,178,603,34,14,Ink,true);
        detail=TextAt("",28,212,602,36,10,Gray);
        start=ActionAt("start",30,253,210,49,Start,true);
        render=ActionAt("render",253,253,181,49,Render);
        stop=ActionAt("stop",447,253,183,49,Stop);stop.Enabled=false;
        export=TextAt("",28,321,331,44,9.5F,Gray); Bind(export,"settings");
        ActionAt("output",367,326,125,35,delegate{Open(Outputs);});
        ActionAt("logs",503,326,127,35,delegate{Open(Logs);});
        status=TextAt("",28,375,602,52,9.5F,Gray);
        status.Tag=new Func<string>(()=>(sessions.Count>1?T("multiple",sessions.Count):"")+T("closing"));
        RefreshList("Welcome"); ShowSelection();
        timer.Interval=350;timer.Tick+=delegate{try{Tick();}catch(Exception e){Error(e);}}; timer.Start();
        FormClosing+=delegate{timer.Stop(); Stop();};
        ResumeLayout(true);
    }
    sealed class LauncherException : IOException {
        public readonly string Key;
        public readonly object[] Args;
        public LauncherException(string key,params object[] args):base(T(key,args)){ Key=key; Args=args; }
    }
    void Error(Exception e){
        var known=e as LauncherException;
        if(known!=null)Bind(detail,known.Key,known.Args);else{detail.Tag=null;detail.Text=e.Message;}
        Bind(state,"failure");
        try{File.AppendAllText(Path.Combine(Logs,"launcher.log"),DateTime.Now+" "+e+Environment.NewLine);}catch{}}
    string Selected(){return Path.Combine(Projects,list.Text);}
    void RefreshList(string preferred){
        string[] names=Directory.GetDirectories(Projects).Where(d=>File.Exists(Path.Combine(d,"index.html"))).Select(d=>Path.GetFileName(d)).OrderBy(d=>d).ToArray();
        list.BeginUpdate(); list.Items.Clear(); list.Items.AddRange(names); list.SelectedIndex=Array.IndexOf(names,preferred);
        if(list.SelectedIndex<0 && names.Length>0) list.SelectedIndex=0;
        list.EndUpdate(); UpdateActions();
    }
    void UpdateActions(){
        Session s;
        bool running=sessions.TryGetValue(Selected(),out s);
        start.Enabled=list.SelectedIndex>=0 && (!running || s.Port!=0);
        Bind(start,running?(s.Port==0?"starting":"open"):"start");
        render.Enabled=encoder==null && list.SelectedIndex>=0;
        stop.Enabled=group!=null;
    }
    void ShowSelection(){
        UpdateActions();
        Session s;
        if(sessions.TryGetValue(Selected(),out s)){
            Bind(state,s.Port==0?"starting":"running");
            if(s.Port==0)Bind(detail,"waiting",list.Text);
            else{detail.Tag=null;detail.Text="127.0.0.1:"+s.Port+"    ·    "+list.Text;}
        } else {
            Bind(state,list.SelectedIndex<0?"noProject":"ready");
            Bind(detail,sessions.Count>0?"other":"readyHint");
        }
        status.Text=((Func<string>)status.Tag)();
    }
    void NewProject(){
        string title,dir;int i=1;
        do {title="Project-"+(i++).ToString("000");dir=Path.Combine(Projects,title);}while(Directory.Exists(dir)||File.Exists(dir));
        using(var dialog=new Form()){
            dialog.Text=T("new");dialog.FormBorderStyle=FormBorderStyle.FixedDialog;
            dialog.ShowInTaskbar=false;dialog.MaximizeBox=dialog.MinimizeBox=false;
            dialog.StartPosition=FormStartPosition.CenterParent;dialog.BackColor=BackColor;
            dialog.Font=new Font("Microsoft YaHei UI",10);dialog.ForeColor=Ink;
            dialog.AutoScaleMode=AutoScaleMode.Dpi;dialog.AutoScaleDimensions=new SizeF(96,96);
            dialog.ClientSize=new Size(486,245);
            var titleLabel=new Label{Text=T("name"),AutoSize=true,Location=new Point(22,19)};
            var name=new TextBox{Text=title,MaxLength=64,Location=new Point(25,47),Width=434,TabIndex=0};
            var message=new Label{Location=new Point(22,81),Size=new Size(442,48),UseMnemonic=false,AutoEllipsis=true};
            var sample=new CheckBox{Text=T("sample"),Size=new Size(439,44),Location=new Point(25,130),TabIndex=1};
            var ok=new Button{Text=T("create"),Location=new Point(305,183),Size=new Size(154,40),BackColor=Green,FlatStyle=FlatStyle.Flat,TabIndex=2};
            ok.FlatAppearance.BorderSize=0;
            var cancel=new Button{Text=T("cancel"),DialogResult=DialogResult.Cancel,Location=new Point(191,183),Size=new Size(102,40),BackColor=Color.White,FlatStyle=FlatStyle.Flat,TabIndex=3};
            cancel.FlatAppearance.BorderColor=Color.LightGray;
            dialog.Controls.AddRange(new Control[]{titleLabel,name,message,sample,ok,cancel});
            dialog.AcceptButton=ok;dialog.CancelButton=cancel;
            Action validate=delegate{
                title=name.Text.Trim();
                string problem=null;
                if(title==""||title.StartsWith(".")||title.EndsWith(".")||title.IndexOfAny(Path.GetInvalidFileNameChars())>=0||
                    Regex.IsMatch(title,@"^(CON|NUL|PRN|AUX|COM[1-9]|LPT[1-9])(\.|$)",RegexOptions.IgnoreCase))
                    problem=T("invalidName");
                else {
                    dir=Path.Combine(Projects,title);
                    if(Directory.Exists(dir)||File.Exists(dir))problem=T("existing");
                }
                ok.Enabled=problem==null;
                message.Text=problem??T("location");
                message.ForeColor=problem==null?Gray:Color.Firebrick;
            };
            name.TextChanged+=delegate{validate();};
            dialog.Shown+=delegate{name.Focus();name.SelectAll();};
            ok.Click+=delegate{
                validate(); if(!ok.Enabled)return;
                try {
                    // Publish only a complete project. A racing creator cannot overwrite a folder.
                    string stage=Path.Combine(Projects,".new-"+Guid.NewGuid().ToString("N"));
                    Directory.CreateDirectory(Path.Combine(stage,"assets"));
                    foreach(var file in Directory.GetFiles(Local(@"launcher\template"))){
                        var src=!sample.Checked && Path.GetFileName(file)=="index.html"?Local(@"launcher\blank.html"):file;
                        File.Copy(src,Path.Combine(stage,Path.GetFileName(file)));
                    }
                    File.Copy(Local(@"app\node_modules\gsap\dist\gsap.min.js"),Path.Combine(stage,@"assets\gsap.min.js"));
                    File.WriteAllText(Path.Combine(stage,"meta.json"),"{\"id\":\""+title+"\",\"name\":\""+title+"\",\"createdAt\":\""+DateTime.UtcNow.ToString("o")+"\"}");
                    Directory.Move(stage,dir);
                    dialog.DialogResult=DialogResult.OK;
                }catch(Exception ex){message.ForeColor=Color.Firebrick;message.Text=T("createFailed",ex.Message);}
            };
            validate();
            if(dialog.ShowDialog(this)!=DialogResult.OK)return;
        }
        RefreshList(title);ShowSelection();Start();
    }
    void Open(string folder){Process.Start(new ProcessStartInfo("explorer.exe","\""+folder+"\""){UseShellExecute=true});}
    void Prepare(string project){
        if(!File.Exists(Path.Combine(project,"index.html")))throw new LauncherException("select");
        foreach(string file in new[]{@"runtime\node\node.exe",@"runtime\chrome-win64\chrome.exe",@"runtime\ffmpeg\ffmpeg.exe",@"runtime\ffmpeg\ffprobe.exe",@"app\node_modules\hyperframes\bin\hyperframes.mjs",@"launcher\run.cjs"})
            if(!File.Exists(Local(file))) throw new LauncherException("missing",file);
        if(group==null)group=new Group();
        stop.Enabled=true;
    }
    void Start(){
        string project=Selected();
        Prepare(project);
        Session session;
        if(sessions.TryGetValue(project,out session)){
            if(session.Port>0)OpenStudio(session);
            return;
        }
        string log=logNumber==0?"preview":"preview-"+logNumber;
        logNumber++;
        File.WriteAllText(Path.Combine(Logs,log+".log"),"");
        session=new Session{Dir=project,Log=log,Since=DateTime.UtcNow,Preview=group.Run(Root,project,"preview",log)};
        sessions.Add(project,session);
        ShowSelection();
    }
    void OpenStudio(Session session){
        browsers.Add(group.Run(Root,session.Dir,"studio",session.Port.ToString()));
        ShowSelection();
    }
    void Render(){
        if(encoder!=null)return;
        string project=Selected();
        Prepare(project);renderName=Path.GetFileName(project);
        dest=Path.Combine(Outputs,renderName+"_"+DateTime.Now.ToString("yyyyMMdd_HHmmss_fff")+".mp4");
        File.WriteAllText(Path.Combine(Logs,"render.log"),"");
        encoder=group.Run(Root,project,"render",dest);UpdateActions();
        Bind(export,"preparing",renderName);
    }
    string ReadLog(string name){
        try{using(var fs=new FileStream(Path.Combine(Logs,name+".log"),FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete)){
            if(fs.Length>16384)fs.Position=fs.Length-16384;
            using(var r=new StreamReader(fs))return r.ReadToEnd();
        }}catch(IOException){return "";}
    }
    void Tick(){
        foreach(var s in sessions.Values.ToArray()){
            if(s.Preview.HasExited){
                s.Preview.Dispose();sessions.Remove(s.Dir);
                ShowSelection();
                if(s.Dir==Selected()){Bind(state,"offline");Bind(detail,"retry",s.Log);}
            }else if(s.Port==0){
                string log=ReadLog(s.Log);
                var m=Regex.Match(log,"\"port\"\\s*:\\s*(\\d+)");
                if(m.Success && Regex.IsMatch(log,"\"ready\"\\s*:\\s*true")){
                    s.Port=int.Parse(m.Groups[1].Value);OpenStudio(s);
                }else if((DateTime.UtcNow-s.Since).TotalSeconds>90 && s.Dir==Selected()){
                    Bind(detail,"slow",s.Log);
                }
            }
        }
        for(int i=browsers.Count-1;i>=0;i--){
            var browser=browsers[i];
            if(!browser.HasExited)continue;
            if(browser.ExitCode!=0)Bind(detail,"browser");
            browser.Dispose();browsers.RemoveAt(i);
        }
        if(encoder!=null){
            if(encoder.HasExited){
                bool ok=encoder.ExitCode==0 && File.Exists(dest) && new FileInfo(dest).Length>0;
                encoder.Dispose();encoder=null;UpdateActions();
                if(ok)Bind(export,"exported",Path.GetFileName(dest));else Bind(export,"exportFailed");
            }else{
                var m=Regex.Match(ReadLog("render"),"\"pct\"\\s*:\\s*(\\d+)",RegexOptions.RightToLeft);
                if(m.Success)Bind(export,"progress",m.Groups[1].Value,renderName);
            }
        }
        if(group!=null && sessions.Count==0 && encoder==null && browsers.Count==0){
            group.Dispose();group=null;UpdateActions();
        }
    }
    void Stop(){
        if(group!=null)group.Dispose();group=null;
        if(encoder!=null){Bind(export,"interrupted");encoder.Dispose();encoder=null;}
        foreach(var session in sessions.Values)session.Preview.Dispose();
        foreach(var browser in browsers)browser.Dispose();
        sessions.Clear();browsers.Clear();logNumber=0;
        ShowSelection();Bind(state,"stopped");Bind(detail,"restart");
    }
}
