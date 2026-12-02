
/** 
 * 空字符串 处理为 undefined
 * 
 * @param data 要解析的 JSON 字符串
 * @param defaultValue 默认值  data  为空值 或  JSON.parse(data) 解析失败)
 * @returns 解析后的 JSON 对象或默认值
 *  */
export const toJson = (data: any, defaultValue?: any) => {
  if (!data) return defaultValue;
  if (typeof data === 'object') {
    return data;
  }
  try {
    return JSON.parse(data);
  } catch (error) {
    return defaultValue;
  }
};


// {key: expires}[]
const invokeGC = (entries: any[], max: number) => {
  const now = Date.now();
  // Find the first non-expired item (sorted: expired -> non-expired)
  let index = entries.findIndex((p) => p.expires > now);
  if (index === -1) {
    // All items are expired, clear all
    return true;
  }
  // From index (non-expired start) to end, only max positions can be retained, calculate how many need to be deleted
  const deleteCount = Math.max(0, entries.length - index - max);
  // Retained index positions, everything before needs to be deleted
  index = index + deleteCount;
  const deleteKeys = entries.slice(0, index).map(p => p.key);
  return deleteKeys;
}


export interface LURStoreItemType {
  expires: number;
  [key: string]: any;
}


export interface LURStoreOptionsType {
  max?: number;
  /** 是否默认支持 序列化，默认不支持 */
  enableSerialize?: boolean;
}
export class LURStore<T extends LURStoreItemType> {

  private max = 1;

  private store = new Map<any, T>();

  private serializeMap = new Map<any, string>();
  private enableSerialize = false;

  constructor(options?: LURStoreOptionsType) {
    this.max = options?.max || 1;
    this.enableSerialize = options?.enableSerialize || false;
  }


  /** 修改最大数量 */
  setMax(max: number) {
    this.max = max;
  }

  update(key: any, value: any) {
    const item = this.tryGet(key)
    this.set(key, {
      ...item,
      ...value,
    });
  }

  set(key: any, value: T) {
    if (this.enableSerialize) {
      this.serializeMap.set(key, JSON.stringify([key, value]));
    }
    this.store.set(key, value);
    // Not exceeding maximum storage capacity, still return
    if (this.store.size <= this.max) {
      return value;
    }
    this.gc();
    return value;
  }
  // 收集过期项
  gc() {
    /**
     * Fallback cleanup operation, to clean up as much as possible, 
     * by default it will trigger cleanup of expired items and those exceeding the limit
     */
    const entries: any[][] = Array.from(this.store.entries());
    entries.sort((a, b) => {
      // @ts-ignore
      return a[1].expires - b[1].expires;
    });
    const deleteResult = invokeGC(entries.map(p => p[1]), this.max);
    if (deleteResult === true) {
      this.clear();
      return;
    }
    deleteResult.forEach(key => this.delete(key));
  }

  tryGet(key: any) {
    // @ts-ignore
    const item = this.store.get(key);
    if (item && item.expires > Date.now()) {
      return item;
    }
  }

  get(key: any) {
    return this.store.get(key);
  }

  getValues() {
    return Array.from(this.store.values());
  }

  delete(key: any) {
    this.store.delete(key);
    this.serializeMap.delete(key);
  }

  clear() {
    this.store.clear();
    this.serializeMap.clear();
  }

  serialize() {
    const values = Array.from(this.serializeMap.values());
    return [
      '{"entries":[',
      values.join(','),
      ']}'
    ].join('')
  }
  
  /**
   * 反序列化存储(批量设置存储)
   * 
   * @param serialized 序列化数据 格式为 {"entries":[ [key, item], [key, item] ]} 的字符串形式
   */
  deserialize(serialized?: string | null) {
    const { entries = [] } = toJson(serialized, {});
    // @ts-ignore
    entries.forEach(([key, item]) => {
      this.serializeMap.set(key, JSON.stringify([key, item]));
      this.store.set(key, item);
    });
    this.gc();
  }
}