"""
NPY to DAT 转换器
简单易用：选择文件 -> 点击转换 -> 完成
"""

import tkinter as tk
from tkinter import filedialog, messagebox
from tkinter import ttk
import numpy as np
import os
import threading

class NPYConverterApp:
    def __init__(self, root):
        self.root = root
        self.root.title("NPY to DAT 转换器")
        self.root.geometry("550x350")
        self.root.resizable(False, False)
        
        # 尝试设置主题
        try:
            style = ttk.Style()
            style.theme_use('clam')
        except:
            pass

        # Variables
        self.file_path = tk.StringVar()
        self.status_var = tk.StringVar(value="准备就绪")
        self.output_path = tk.StringVar()

        # UI Layout
        self.create_widgets()

    def create_widgets(self):
        # 标题
        title_lbl = tk.Label(self.root, text="体数据 NPY 转 DAT 转换器", 
                           font=("Microsoft YaHei", 16, "bold"))
        title_lbl.pack(pady=(20, 5))
        
        # 副标题
        subtitle_lbl = tk.Label(self.root, text="将 NPY 文件转换为 WebGL 可用的 DAT 格式",
                              font=("Microsoft YaHei", 9), fg="gray")
        subtitle_lbl.pack(pady=(0, 15))

        # 文件选择区域
        frame_input = tk.Frame(self.root)
        frame_input.pack(fill=tk.X, padx=25, pady=5)

        tk.Label(frame_input, text="选择文件:", font=("Microsoft YaHei", 10)).pack(side=tk.LEFT)
        
        self.entry_path = tk.Entry(frame_input, textvariable=self.file_path, width=45, 
                                   font=("Microsoft YaHei", 9))
        self.entry_path.pack(side=tk.LEFT, fill=tk.X, expand=True, padx=(10, 10))

        btn_browse = tk.Button(frame_input, text="浏览...", command=self.browse_file,
                             bg="#f0f0f0", font=("Microsoft YaHei", 9))
        btn_browse.pack(side=tk.RIGHT)

        # 输出路径显示
        frame_output = tk.Frame(self.root)
        frame_output.pack(fill=tk.X, padx=25, pady=5)
        
        tk.Label(frame_output, text="输出路径:", font=("Microsoft YaHei", 10)).pack(side=tk.LEFT)
        
        self.entry_output = tk.Entry(frame_output, textvariable=self.output_path, width=45,
                                    font=("Microsoft YaHei", 9), state='readonly')
        self.entry_output.pack(side=tk.LEFT, fill=tk.X, expand=True, padx=(10, 0))

        # 信息提示
        info_frame = tk.Frame(self.root, bg="#e8f4fc", relief=tk.SOLID, borderwidth=1)
        info_frame.pack(fill=tk.X, padx=25, pady=15)
        
        info_text = tk.Label(info_frame, 
                           text="✓ 自动归一化到 0-255 范围\n✓ 输出格式: float32 二进制文件",
                           font=("Microsoft YaHei", 9), bg="#e8f4fc", fg="#2563eb",
                           justify=tk.LEFT)
        info_text.pack(padx=10, pady=8)

        # 转换按钮
        self.btn_convert = tk.Button(self.root, text="开始转换", 
                                     command=self.start_conversion_thread, 
                                     bg="#2563eb", fg="white", 
                                     font=("Microsoft YaHei", 12, "bold"),
                                     height=2, width=20)
        self.btn_convert.pack(pady=10)

        # 状态栏
        self.lbl_status = tk.Label(self.root, textvariable=self.status_var, 
                                   fg="gray", font=("Microsoft YaHei", 9))
        self.lbl_status.pack(side=tk.BOTTOM, pady=10)

        # 进度条
        self.progress = ttk.Progressbar(self.root, mode='indeterminate', length=500)

    def browse_file(self):
        filename = filedialog.askopenfilename(
            title="选择 NPY 文件",
            filetypes=[("Numpy 文件", "*.npy"), ("所有文件", "*.*")]
        )
        if filename:
            self.file_path.set(filename)
            # 自动设置输出路径
            base = os.path.splitext(filename)[0]
            self.output_path.set(base + ".dat")
            self.status_var.set("已选择: " + os.path.basename(filename))

    def start_conversion_thread(self):
        if not self.file_path.get():
            messagebox.showwarning("提示", "请先选择文件！")
            return
        
        # 禁用按钮并开始进度条
        self.btn_convert.config(state=tk.DISABLED, bg="#cccccc")
        self.progress.pack(fill=tk.X, padx=25, pady=(0, 5))
        self.progress.start(10)
        
        # 在独立线程中运行转换
        threading.Thread(target=self.convert_logic, daemon=True).start()

    def convert_logic(self):
        try:
            input_path = self.file_path.get()
            output_path = self.output_path.get()
            
            # 加载数据
            self.root.after(0, lambda: self.status_var.set("正在加载 NPY 文件..."))
            data = np.load(input_path)
            
            # 获取源数据的范围
            src_min = data.min()
            src_max = data.max()
            
            self.root.after(0, lambda: self.status_var.set(
                f"源数据范围: [{src_min:.4f}, {src_max:.4f}] -> 目标范围: [0, 255]"))
            
            # 线性归一化到目标范围 [0, 255]
            # 与 convert_npy_to_dat.py 的逻辑完全一致
            normalized_data = (data - src_min) / (src_max - src_min) * (255 - 0) + 0
            
            # 转换为 float32 并保存为二进制
            normalized_data = normalized_data.astype(np.float32)
            
            self.root.after(0, lambda: self.status_var.set("正在保存 DAT 文件..."))
            normalized_data.tofile(output_path)
            
            # 成功更新UI
            self.root.after(0, lambda: self.conversion_success(output_path, normalized_data.size, 
                                                             normalized_data.min(), normalized_data.max()))
            
        except Exception as e:
            self.root.after(0, lambda: self.conversion_error(str(e)))

    def conversion_success(self, path, num_elements, data_min, data_max):
        self.progress.stop()
        self.progress.pack_forget()
        self.btn_convert.config(state=tk.NORMAL, bg="#2563eb")
        
        file_size = os.path.getsize(path) / (1024 * 1024)  # MB
        
        self.status_var.set(f"转换完成! 输出范围: [{data_min:.4f}, {data_max:.4f}]")
        messagebox.showinfo("转换成功", 
                           f"文件已成功转换！\n\n"
                           f"输出路径: {path}\n"
                           f"数据点数: {num_elements:,}\n"
                           f"文件大小: {file_size:.2f} MB\n"
                           f"输出范围: [{data_min:.4f}, {data_max:.4f}]\n\n"
                           f"将生成的 .dat 文件放到 volume 目录即可在 WebGL 中使用。")

    def conversion_error(self, error_msg):
        self.progress.stop()
        self.progress.pack_forget()
        self.btn_convert.config(state=tk.NORMAL, bg="#2563eb")
        self.status_var.set("转换失败")
        messagebox.showerror("错误", f"转换过程中发生错误：\n\n{error_msg}")

if __name__ == "__main__":
    root = tk.Tk()
    app = NPYConverterApp(root)
    root.mainloop()
