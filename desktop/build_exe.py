import subprocess
import sys
import os

def build():
    print("=========================================")
    print("Building VectorForge Desktop Executable...")
    print("=========================================")
    
    # Path to local virtual environment pyinstaller
    venv_pyinstaller = os.path.join("venv", "Scripts", "pyinstaller.exe")
    
    if not os.path.exists(venv_pyinstaller):
        print(f"Error: PyInstaller not found at {venv_pyinstaller}. Please run pip install first.")
        sys.exit(1)
        
    cmd = [
        venv_pyinstaller,
        "--onefile",         # Bundle into a single executable file
        "--windowed",        # Do not open command console on run (GUI only)
        "--name=VectorForge",# Name of the output executable
        "main.py"            # Entry script
    ]
    
    print("Running PyInstaller compiler command:")
    print(" ".join(cmd))
    
    result = subprocess.run(cmd)
    if result.returncode == 0:
        print("\n=========================================")
        print("Success! Standalone executable compiled.")
        print("VectorForge.exe has been created in:")
        print(os.path.abspath("dist/VectorForge.exe"))
        print("=========================================")
    else:
        print("\n=========================================")
        print("Compilation failed with exit code:", result.returncode)
        print("=========================================")
        sys.exit(result.returncode)

if __name__ == "__main__":
    build()
