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
  Var LitoDirEdit

  Function litoNormalizeDir
    ${If} $INSTDIR == ""
      Return
    ${EndIf}

    StrLen $1 $INSTDIR
    ${If} $1 > 3
      StrCpy $2 $INSTDIR 1 -1
      ${If} $2 == "\"
        IntOp $1 $1 - 1
        StrCpy $INSTDIR $INSTDIR $1
      ${EndIf}
    ${EndIf}

    StrLen $1 $INSTDIR
    ${If} $1 >= 13
      IntOp $2 $1 - 12
      StrCpy $3 $INSTDIR 12 $2
      System::Call 'kernel32::lstrcmpiW(t r3, t "youyacaolito") i.r5'
      ${If} $5 == 0
        IntOp $4 $2 - 1
        StrCpy $6 $INSTDIR 1 $4
        ${If} $6 == "\"
          Return
        ${EndIf}
      ${EndIf}
    ${EndIf}

    StrCpy $2 $INSTDIR 1 -1
    ${If} $2 == "\"
      StrCpy $INSTDIR "$INSTDIRyouyacaolito"
    ${Else}
      StrCpy $INSTDIR "$INSTDIR\youyacaolito"
    ${EndIf}
  FunctionEnd

  Function litoDirCreate
    ${if} ${isUpdated}
      Abort
    ${endif}
    Call litoNormalizeDir

    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}

    ${NSD_CreateLabel} 0 0 100% 28u "选择安装位置。浏览之后，会在所选路径下自动使用 youyacaolito 文件夹，不会直接装进根目录。"
    Pop $0

    ${NSD_CreateText} 0 36u 74% 14u ""
    Pop $LitoDirEdit
    ${NSD_SetText} $LitoDirEdit $INSTDIR

    ${NSD_CreateButton} 76% 36u 24% 14u "浏览..."
    Pop $0
    ${NSD_OnClick} $0 litoDirBrowse

    GetDlgItem $0 $HWNDPARENT 1
    SendMessage $0 ${WM_SETTEXT} 0 "STR:安装"

    nsDialogs::Show
  FunctionEnd

  Function litoDirBrowse
    ${NSD_GetText} $LitoDirEdit $0
    StrLen $1 $0
    ${If} $1 >= 13
      IntOp $2 $1 - 12
      StrCpy $3 $0 12 $2
      System::Call 'kernel32::lstrcmpiW(t r3, t "youyacaolito") i.r5'
      ${If} $5 == 0
        IntOp $4 $2 - 1
        StrCpy $6 $0 1 $4
        ${If} $6 == "\"
          StrCpy $0 $0 $2
        ${EndIf}
      ${EndIf}
    ${EndIf}
    nsDialogs::SelectFolderDialog "选择文件夹" "$0"
    Pop $0
    ${If} $0 == "error"
    ${OrIf} $0 == ""
      Return
    ${EndIf}
    StrCpy $INSTDIR $0
    Call litoNormalizeDir
    ${NSD_SetText} $LitoDirEdit $INSTDIR
  FunctionEnd

  Function litoDirLeave
    ${NSD_GetText} $LitoDirEdit $INSTDIR
    Call litoNormalizeDir
    ${NSD_SetText} $LitoDirEdit $INSTDIR
    ClearErrors
    CreateDirectory "$INSTDIR"
    ${If} ${Errors}
      MessageBox MB_OK|MB_ICONEXCLAMATION "这个位置无法创建 youyacaolito 文件夹，请另选一个目录。"
      Abort
    ${EndIf}
  FunctionEnd

  Page custom litoDirCreate litoDirLeave "选择安装位置"
!macroend

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "安装说明"
  !define MUI_WELCOMEPAGE_TEXT "成都市一颗优雅草科技有限公司$\r$\n$\r$\n官网：www.youyacao.com$\r$\n优雅草软件大全：www.youyacao.cn$\r$\n$\r$\n本向导将安装优雅草 Lito。$\r$\n选择安装位置并浏览本地路径后，会自动在该路径下创建 youyacaolito 文件夹。$\r$\n安装后可以打开和编辑本机的 Word、Excel、PPT 文件。$\r$\n.doc、.docx 使用 Word 图标，表格使用 Excel 图标，幻灯片使用 PPT 图标。$\r$\n$\r$\n安装完成时可以选择是否关联这些格式、是否创建右键快捷方式和桌面快捷方式，默认都会勾选。"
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
