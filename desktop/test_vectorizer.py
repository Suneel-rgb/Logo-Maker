import os
from vectorizer import vectorize_logo

def test():
    print("Testing Python vectorizer pipeline...")
    input_path = "C:/Users/user/.gemini/antigravity-ide/brain/ea6717f0-dff6-49be-9b1c-baf0553c4b64/media__1781337727222.png"
    output_dir = "D:/Projects/Logo-Maker/desktop/test_output"
    
    result = vectorize_logo(
        input_image_path=input_path,
        output_dir=output_dir,
        target_width=2000,
        transparent=True,
        turd_size=5,
        corner_threshold=60
    )
    
    print("\nRebuilt files generated:")
    for key, path in result.items():
        print(f" - {key}: {path} (exists: {os.path.exists(path)})")

if __name__ == "__main__":
    test()
