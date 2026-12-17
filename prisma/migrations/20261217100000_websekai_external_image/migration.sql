ALTER TABLE "Post" ADD COLUMN "externalImageUrl" TEXT, ADD COLUMN "sourceEventKey" VARCHAR(128);
CREATE UNIQUE INDEX "Post_sourceEventKey_key" ON "Post"("sourceEventKey");
