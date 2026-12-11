; Copyright (c) 2026 成都市一颗优雅草科技有限公司
; 官方网站: www.youyacao.com
; 
; 作者: 成都市一颗优雅草科技有限公司
; 本项目参与组员: 卓伊凡
; 卓伊凡抖音号：zhuoivan
; 联系邮箱: 422108995@qq.com
; 所属企业: 成都市一颗优雅草科技有限公司
; 优雅草开源QQ交流群：929353806

!macro litoContextMenu EXT
  WriteRegStr SHELL_CONTEXT "Software\Classes\SystemFileAssociations\.${EXT}\shell\YouyacaoLito" "" "用优雅草 Lito 打开"
  WriteRegStr SHELL_CONTEXT "Software\Classes\SystemFileAssociations\.${EXT}\shell\YouyacaoLito" "Icon" `"$appExe",0`
  WriteRegStr SHELL_CONTEXT "Software\Classes\SystemFileAssociations\.${EXT}\shell\YouyacaoLito\command" "" `"$appExe" "%1"`
!macroend

!macro litoAddContextMenu
  !insertmacro litoContextMenu "doc"
  !insertmacro litoContextMenu "docx"
  !insertmacro litoContextMenu "xls"
  !insertmacro litoContextMenu "xlsx"
  !insertmacro litoContextMenu "csv"
  !insertmacro litoContextMenu "ppt"
  !insertmacro litoContextMenu "pptx"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0x1000, i 0, i 0)'
!macroend

!macro litoRemoveContextMenu
  DeleteRegKey SHELL_CONTEXT "Software\Classes\SystemFileAssociations\.doc\shell\YouyacaoLito"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\SystemFileAssociations\.docx\shell\YouyacaoLito"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\SystemFileAssociations\.xls\shell\YouyacaoLito"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\SystemFileAssociations\.xlsx\shell\YouyacaoLito"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\SystemFileAssociations\.csv\shell\YouyacaoLito"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\SystemFileAssociations\.ppt\shell\YouyacaoLito"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\SystemFileAssociations\.pptx\shell\YouyacaoLito"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0x1000, i 0, i 0)'
!macroend

!macro litoQuoteOpenCommand FILECLASS
  WriteRegStr SHELL_CONTEXT "Software\Classes\${FILECLASS}\shell\open\command" "" `"$appExe" "%1"`
!macroend

!macro customInstall
  !insertmacro litoAddContextMenu
  !insertmacro litoQuoteOpenCommand "YouyacaoLito.Word"
  !insertmacro litoQuoteOpenCommand "YouyacaoLito.Excel"
  !insertmacro litoQuoteOpenCommand "YouyacaoLito.PowerPoint"
!macroend

!macro customUnInstall
  !insertmacro litoRemoveContextMenu
!macroend

!macro customPageAfterChangeDir
  Var LitoDefaultDir
  Var LitoUseCustom

  Function litoModeCreate
    ${if} ${isUpdated}
      Abort
    ${endif}

    StrCpy $LitoDefaultDir "$PROGRAMFILES64\优雅草 Lito"
    StrCpy $LitoUseCustom 0
    StrCpy $INSTDIR $LitoDefaultDir

    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}

    ${NSD_CreateLabel} 0 0 100% 36u "默认安装到 C 盘的 Program Files。点下方的「默认安装」即可。$\r$\n要装到自己的文件夹，点「自定义安装」，选中的目录会原样使用。"
    Pop $0

    ${NSD_CreateLabel} 0 42u 100% 12u "默认位置"
    Pop $0

    ${NSD_CreateLabel} 0 56u 100% 18u "$LitoDefaultDir"
    Pop $0

    ${NSD_CreateButton} 0 80u 160u 16u "自定义安装"
    Pop $0
    ${NSD_OnClick} $0 litoCustomDir

    GetDlgItem $0 $HWNDPARENT 1
    SendMessage $0 ${WM_SETTEXT} 0 "STR:默认安装"

    nsDialogs::Show
  FunctionEnd

  Function litoCustomDir
    nsDialogs::SelectFolderDialog "选择自己的安装文件夹" "$LitoDefaultDir"
    Pop $0
    ${If} $0 == "error"
    ${OrIf} $0 == ""
      Return
    ${EndIf}
    StrLen $1 $0
    ${If} $1 <= 3
      MessageBox MB_OK|MB_ICONEXCLAMATION "请选择一个文件夹。不要直接装到磁盘根目录。"
      Return
    ${EndIf}
    StrCpy $INSTDIR $0
    StrCpy $LitoUseCustom 1
    GetDlgItem $1 $HWNDPARENT 1
    SendMessage $HWNDPARENT ${WM_COMMAND} 1 $1
  FunctionEnd

  Function litoModeLeave
    ${If} $LitoUseCustom != 1
      StrCpy $INSTDIR $LitoDefaultDir
    ${EndIf}
    ClearErrors
    CreateDirectory "$INSTDIR"
    ${If} ${Errors}
      MessageBox MB_OK|MB_ICONEXCLAMATION "这个位置无法安装：$INSTDIR$\r$\n请点「自定义安装」另选一个文件夹。"
      StrCpy $LitoUseCustom 0
      StrCpy $INSTDIR $LitoDefaultDir
      Abort
    ${EndIf}
  FunctionEnd

  Page custom litoModeCreate litoModeLeave "选择安装方式"
!macroend

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "安装说明"
  !define MUI_WELCOMEPAGE_TEXT "成都市一颗优雅草科技有限公司$\r$\n$\r$\n官网：www.youyacao.com$\r$\n优雅草软件大全：www.youyacao.cn$\r$\n$\r$\n本向导将安装优雅草 Lito。$\r$\n下一步可以选择默认安装，位置是 C 盘 Program Files 里的「优雅草 Lito」。$\r$\n也可以点「自定义安装」，自己选择一个文件夹。$\r$\n安装后可以打开和编辑本机的 Word、Excel、PPT 文件。$\r$\n$\r$\n安装完成时可以选择是否关联这些格式、是否创建右键快捷方式和桌面快捷方式，默认都会勾选。"
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customFinishPage
  Var LitoAssociate
  Var LitoContext
  Var LitoDesktop
  Var LitoRun

  Function litoFinishCreate
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}

    ${NSD_CreateLabel} 0 0 100% 28u "安装已完成。下面的选项默认都会执行，不需要的可以取消勾选。"
    Pop $0

    ${NSD_CreateCheckbox} 0 36u 100% 14u "关联 Word、Excel、PPT 相关格式（.doc .docx .xls .xlsx .csv .ppt .pptx）"
    Pop $LitoAssociate
    ${NSD_Check} $LitoAssociate

    ${NSD_CreateCheckbox} 0 54u 100% 14u "创建右键快捷方式（用优雅草 Lito 打开）"
    Pop $LitoContext
    ${NSD_Check} $LitoContext

    ${NSD_CreateCheckbox} 0 72u 100% 14u "创建桌面快捷方式"
    Pop $LitoDesktop
    ${NSD_Check} $LitoDesktop

    ${NSD_CreateCheckbox} 0 96u 100% 14u "立即运行优雅草 Lito"
    Pop $LitoRun
    ${NSD_Check} $LitoRun

    GetDlgItem $0 $HWNDPARENT 3
    EnableWindow $0 0
    GetDlgItem $0 $HWNDPARENT 2
    EnableWindow $0 0
    GetDlgItem $0 $HWNDPARENT 1
    SendMessage $0 ${WM_SETTEXT} 0 "STR:完成"

    nsDialogs::Show
  FunctionEnd

  Function litoFinishLeave
    ${NSD_GetState} $LitoAssociate $0
    ${If} $0 != ${BST_CHECKED}
      !insertmacro APP_UNASSOCIATE "doc" "YouyacaoLito.Word"
      !insertmacro APP_UNASSOCIATE "docx" "YouyacaoLito.Word"
      !insertmacro APP_UNASSOCIATE "xls" "YouyacaoLito.Excel"
      !insertmacro APP_UNASSOCIATE "xlsx" "YouyacaoLito.Excel"
      !insertmacro APP_UNASSOCIATE "csv" "YouyacaoLito.Excel"
      !insertmacro APP_UNASSOCIATE "ppt" "YouyacaoLito.PowerPoint"
      !insertmacro APP_UNASSOCIATE "pptx" "YouyacaoLito.PowerPoint"
      !insertmacro UPDATEFILEASSOC
    ${EndIf}

    ${NSD_GetState} $LitoContext $0
    ${If} $0 != ${BST_CHECKED}
      !insertmacro litoRemoveContextMenu
    ${EndIf}

    ${NSD_GetState} $LitoDesktop $0
    ${If} $0 != ${BST_CHECKED}
      WinShell::UninstShortcut "$newDesktopLink"
      Delete "$newDesktopLink"
      System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
    ${EndIf}

    ${NSD_GetState} $LitoRun $0
    ${If} $0 == ${BST_CHECKED}
      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${else}
        StrCpy $1 ""
      ${endif}
      HideWindow
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    ${EndIf}
  FunctionEnd

  Page custom litoFinishCreate litoFinishLeave "完成安装"
!macroend
