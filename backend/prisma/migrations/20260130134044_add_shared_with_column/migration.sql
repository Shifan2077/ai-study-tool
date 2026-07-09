-- AlterTable
ALTER TABLE "FlashcardDeck" ADD COLUMN     "sharedWith" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Quiz" ADD COLUMN     "sharedWith" TEXT[] DEFAULT ARRAY[]::TEXT[];
