using System;
using System.Collections.Generic;
using System.IO;
using System.Windows.Forms;

sealed partial class Launcher {
    static readonly string[] Codes = {"zh-CN", "en", "ko", "ja"};
    static readonly string[] Languages = {"简体中文", "English", "한국어", "日本語"};
    static readonly Dictionary<string,string[]> Words = new Dictionary<string,string[]> {
        {"caption", new[]{"本地启动器","Local launcher","로컬 실행기","ローカルランチャー"}},
        {"local", new[]{"本地","LOCAL","로컬","ローカル"}},
        {"language", new[]{"启动器语言","Launcher language","실행기 언어","ランチャーの言語"}},
        {"preference", new[]{"无法保存语言设置。","Could not save language preference.","언어 설정을 저장하지 못했습니다.","言語設定を保存できませんでした。"}},
        {"project", new[]{"当前工程","Current project","현재 프로젝트","現在のプロジェクト"}},
        {"new", new[]{"新建工程","New project","새 프로젝트","新規作成"}},
        {"folder", new[]{"工程目录","Project folder","프로젝트 폴더","保存フォルダー"}},
        {"start", new[]{"启动 Studio","Start Studio","Studio 시작","Studio を起動"}},
        {"open", new[]{"打开 Studio","Open Studio","Studio 열기","Studio を開く"}},
        {"stop", new[]{"全部停止","Stop all","모두 중지","すべて停止"}},
        {"render", new[]{"导出 MP4","Export MP4","MP4 내보내기","MP4 書き出し"}},
        {"output", new[]{"输出目录","Output folder","출력 폴더","出力フォルダー"}},
        {"logs", new[]{"运行日志","View logs","로그 보기","ログを表示"}},
        {"ready", new[]{"准备就绪","Ready","준비 완료","準備完了"}},
        {"noProject", new[]{"请新建工程","Create a project to begin","새 프로젝트를 만드세요","プロジェクトを作成してください"}},
        {"readyHint", new[]{"启动后将在独立窗口打开本地编辑器。","Studio will open in a separate window.","Studio가 별도 창에서 열립니다.","Studio は別ウィンドウで開きます。"}},
        {"other", new[]{"其他工程仍在运行。启动当前工程会打开新窗口。","Other projects are running. This project will open in a new window.","다른 프로젝트가 실행 중입니다. 이 프로젝트는 새 창에서 열립니다.","ほかのプロジェクトは実行中です。このプロジェクトは新しいウィンドウで開きます。"}},
        {"multiple", new[]{"已启动 {0} 个工程。","{0} projects running. ","프로젝트 {0}개 실행 중. ","{0} 件のプロジェクトを実行中。"}},
        {"closing", new[]{"关闭启动器会停止全部预览、专用浏览器和正在进行的导出。","Closing the launcher stops all previews, the Studio browser and active exports.","실행기를 닫으면 모든 미리 보기, 전용 브라우저 및 진행 중인 내보내기가 중지됩니다.","終了するとすべてのプレビュー、専用ブラウザー、書き出し処理が停止します。"}},
        {"starting", new[]{"启动中…","Starting…","시작 중…","起動中…"}},
        {"waiting", new[]{"等待预览服务就绪  ·  {0}","Waiting for preview  ·  {0}","미리 보기 준비 중  ·  {0}","プレビューを準備中  ·  {0}"}},
        {"running", new[]{"Studio 运行中","Studio is running","Studio 실행 중","Studio 実行中"}},
        {"stopped", new[]{"已停止","Stopped","중지됨","停止しました"}},
        {"restart", new[]{"可以切换工程或重新启动。","Switch projects or start Studio again.","프로젝트를 전환하거나 Studio를 다시 시작하세요.","プロジェクトの切り替えや Studio の再起動ができます。"}},
        {"settings", new[]{"导出设置  ·  MP4   /   30 fps","Export  ·  MP4   /   30 fps","내보내기  ·  MP4   /   30 fps","書き出し  ·  MP4   /   30 fps"}},
        {"preparing", new[]{"准备导出  ·  {0}","Preparing export  ·  {0}","내보내기 준비 중  ·  {0}","書き出しの準備中  ·  {0}"}},
        {"progress", new[]{"导出 {0}%  ·  {1}","Exporting {0}%  ·  {1}","내보내는 중 {0}%  ·  {1}","書き出し中 {0}%  ·  {1}"}},
        {"exported", new[]{"已导出  ·  {0}","Exported  ·  {0}","내보내기 완료  ·  {0}","書き出し完了  ·  {0}"}},
        {"exportFailed", new[]{"导出失败，请查看 render.log","Export failed. See render.log.","내보내기 실패. render.log를 확인하세요.","書き出し失敗。render.log を確認してください。"}},
        {"interrupted", new[]{"导出已中断","Export interrupted","내보내기 중단됨","書き出しを中断しました"}},
        {"name", new[]{"工程名称","Project name","프로젝트 이름","プロジェクト名"}},
        {"sample", new[]{"载入 Welcome 示例动画（默认创建空白工程）","Load the Welcome sample instead of a blank project","빈 프로젝트 대신 Welcome 예제 불러오기","空のプロジェクトの代わりに Welcome サンプルを読み込む"}},
        {"create", new[]{"创建并打开","Create and open","만들고 열기","作成して開く"}},
        {"cancel", new[]{"取消","Cancel","취소","キャンセル"}},
        {"invalidName", new[]{"请输入有效的工程名称，可使用文字、数字和空格。","Enter a valid project name using letters, numbers or spaces.","문자, 숫자, 공백 등을 사용하여 올바른 프로젝트 이름을 입력하세요.","文字、数字、スペースなどを使って有効な名前を入力してください。"}},
        {"existing", new[]{"此名称已存在，请换个名称。","That name is already in use. Choose another.","이미 사용 중인 이름입니다. 다른 이름을 입력하세요.","この名前は使用中です。別の名前を入力してください。"}},
        {"location", new[]{"将保存到 projects 文件夹，其他工程会保持打开。","Saved in the projects folder. Other projects will stay open.","projects 폴더에 저장됩니다. 다른 프로젝트는 열린 상태로 유지됩니다.","projects フォルダーに保存します。ほかのプロジェクトは開いたままです。"}},
        {"createFailed", new[]{"创建失败。{0}","Could not create project. {0}","프로젝트 생성 실패. {0}","作成できませんでした。{0}"}},
        {"failure", new[]{"操作失败","Operation failed","작업 실패","操作に失敗しました"}},
        {"select", new[]{"请先选择有效工程。","Select a valid project first.","먼저 올바른 프로젝트를 선택하세요.","有効なプロジェクトを選択してください。"}},
        {"missing", new[]{"缺少文件  {0}","Missing file  {0}","파일 없음  {0}","ファイルがありません  {0}"}},
        {"offline", new[]{"预览未运行","Preview stopped","미리 보기 중지됨","プレビューが停止しました"}},
        {"retry", new[]{"请查看运行日志 {0}.log 后重试。","Check {0}.log and try again.","{0}.log를 확인하고 다시 시도하세요.","{0}.log を確認してから再試行してください。"}},
        {"slow", new[]{"启动时间较长，请查看 {0}.log。其他工程可正常使用。","Startup is taking longer than usual. See {0}.log. Other projects are available.","시작이 늦어지고 있습니다. {0}.log를 확인하세요. 다른 프로젝트는 사용 가능합니다.","起動に時間がかかっています。{0}.log を確認してください。ほかのプロジェクトは使用できます。"}},
        {"browser", new[]{"浏览器已退出。可重新打开 Studio 或查看 studio.log。","Browser closed. Reopen Studio or check studio.log.","브라우저가 종료되었습니다. Studio를 다시 열거나 studio.log를 확인하세요.","ブラウザーが終了しました。Studio を再度開くか studio.log を確認してください。"}}
    };
    static int language;
    static string Preference {get{return Local(@"data\launcher-locale.txt");}}
    static string Caption {get{return "HyperFrames  ·  "+T("caption");}}
    static string T(string key,params object[] args){
        return string.Format(Words[key][language],args);
    }
    static void Bind(Control c,string key,params object[] args){
        Func<string> value=()=>T(key,args);
        c.Tag=value;
        c.Text=value();
    }
    static void LoadLanguage(){
        try { language=Math.Max(0,Array.IndexOf(Codes,File.ReadAllText(Preference).Trim())); }
        catch(IOException){ language=0; }
        catch(UnauthorizedAccessException){ language=0; }
    }
    void LanguageMenu(){
        var menu=new ComboBox { Name="LauncherLanguage", DropDownStyle=ComboBoxStyle.DropDownList,
            Font=new System.Drawing.Font("Microsoft YaHei UI",10), AccessibleName=T("language") };
        menu.SetBounds(501,23,129,29);
        menu.Items.AddRange(Languages); menu.SelectedIndex=language;
        menu.SelectedIndexChanged+=delegate{
            if(menu.SelectedIndex<0)return;
            language=menu.SelectedIndex;
            Text=Caption;menu.AccessibleName=T("language");
            foreach(Control c in Controls){
                var value=c.Tag as Func<string>;
                if(value!=null)c.Text=value();
            }
            try { File.WriteAllText(Preference,Codes[language]); }
            catch(Exception e){ MessageBox.Show(this,T("preference")+Environment.NewLine+e.Message,Caption,MessageBoxButtons.OK,MessageBoxIcon.Warning); }
        };
        Controls.Add(menu);menu.BringToFront();
    }
}

