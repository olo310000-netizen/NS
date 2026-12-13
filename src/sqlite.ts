import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
mkdirSync('data',{recursive:true});
const sql=new DatabaseSync('data/norte.sqlite');
sql.exec('PRAGMA journal_mode=WAL');
sql.exec(readFileSync('src/drizzle/0000_narrow_morph.sql','utf8').replaceAll('CREATE TABLE ','CREATE TABLE IF NOT EXISTS '));
export const database={
 prepare(query:string){const stmt=sql.prepare(query);return {bind(...values:any[]){return {
 all(){return {results:stmt.all(...values)}},run(){return {meta:stmt.run(...values)}}
 }}}},
 batch(items:{run:()=>unknown}[]){sql.exec('BEGIN');try{const rows=items.map(x=>x.run());sql.exec('COMMIT');return rows}catch(e){sql.exec('ROLLBACK');throw e}}
};
