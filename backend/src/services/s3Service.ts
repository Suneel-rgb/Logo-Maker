import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

const useS3 = !!(
  process.env.AWS_ACCESS_KEY_ID &&
  process.env.AWS_SECRET_ACCESS_KEY &&
  process.env.AWS_S3_BUCKET
);

let s3Client: S3Client | null = null;
if (useS3) {
  s3Client = new S3Client({
    region: process.env.AWS_REGION || "us-east-1",
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
  });
}

// Local storage configuration
const LOCAL_UPLOAD_DIR = path.join(__dirname, "../../uploads");
if (!fs.existsSync(LOCAL_UPLOAD_DIR)) {
  fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
}

export async function uploadFile(
  buffer: Buffer,
  filename: string,
  contentType: string
): Promise<string> {
  const fileKey = `${Date.now()}-${filename}`;

  if (useS3 && s3Client) {
    try {
      const bucketName = process.env.AWS_S3_BUCKET!;
      await s3Client.send(
        new PutObjectCommand({
          Bucket: bucketName,
          Key: fileKey,
          Body: buffer,
          ContentType: contentType,
        })
      );
      const region = process.env.AWS_REGION || "us-east-1";
      return `https://${bucketName}.s3.${region}.amazonaws.com/${fileKey}`;
    } catch (error) {
      console.error("AWS S3 Upload failed. Falling back to local storage.", error);
    }
  }

  // Local storage fallback
  const filePath = path.join(LOCAL_UPLOAD_DIR, fileKey);
  fs.writeFileSync(filePath, buffer);

  const serverPort = process.env.PORT || 5000;
  return `http://localhost:${serverPort}/uploads/${fileKey}`;
}
