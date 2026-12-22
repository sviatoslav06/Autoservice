import { prisma } from '../../config/db';
import { HttpError } from '../../utils/http-error';

export class PartFieldService {

  async create(data: any) {
    const category = await prisma.partCategory.findUnique({
      where: { id: data.categoryId }
    });

    if (!category) {
      throw new HttpError(404, 'Категорію не знайдено');
    }

    return prisma.partCategoryField.create({ data });
  }

  async getByCategory(categoryId: number) {
    return prisma.partCategoryField.findMany({
      where: { categoryId }
    });
  }

  async update(id: number, data: any) {
    if (typeof data.categoryId === 'number') {
      const category = await prisma.partCategory.findUnique({
        where: { id: data.categoryId }
      });

      if (!category) {
        throw new HttpError(404, 'Категорію не знайдено');
      }
    }

    return prisma.partCategoryField.update({
      where: { id },
      data
    });
  }

  async delete(id: number) {
    const usageCount = await prisma.partCustomField.count({
      where: { fieldId: id }
    });

    if (usageCount > 0) {
      throw new HttpError(409, 'Не можна видалити поле, яке вже заповнене в деталях');
    }

    return prisma.partCategoryField.delete({
      where: { id }
    });
  }
}
